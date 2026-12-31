"""Train a lightweight passage ranker on top of the frozen local FLAN-T5."""
import csv
import json
import random
import re
from pathlib import Path

import torch
from torch import nn
from torch.nn.functional import normalize, softplus

ROOT = Path(__file__).resolve().parent
WEIGHTS = ROOT / "model" / "ranker.json"


def intent_features(question, passage):
    q, p = question.lower(), passage.lower()
    definition = bool(re.search(r"\b(what is|what are|define|explain)\b", q))
    mechanism = bool(re.search(r"\b(how|why|explain|causes?)\b", q))
    risk = bool(re.search(r"\b(drawbacks?|limitations?|risks?|problems?|disadvantages?)\b", q))
    defines = bool(re.search(r"\b(is (a|an|the)|are (a|an|the)|means|refers to|defined as)\b", p))
    explains = bool(re.search(r"\b(by|when|through|using|because|into|from|causes?|converts?|produces?|translates?|turns?|creates?|uses?|moves?|learns?|changes?|drives?)\b", p))
    limitation = bool(re.search(r"\b(problem|limited|costly|difficult|expensive|can be|can require|hard to|waste|damage)\b", p))
    return [0.25*float(v) for v in (definition and defines and not risk, mechanism and explains,
            limitation and not risk, risk and limitation, risk and defines)]


@torch.inference_mode()
def features(model, tokenizer, questions, passages):
    def encode(texts):
        tokens = tokenizer(texts, padding=True, truncation=True, max_length=160, return_tensors="pt")
        mask = tokens.attention_mask.bool() & (tokens.input_ids != tokenizer.eos_token_id)
        hidden = model.encoder(**tokens).last_hidden_state
        mean = normalize((hidden * mask.unsqueeze(-1)).sum(1) / mask.sum(1, keepdim=True).clamp_min(1))
        return mean, normalize(hidden), mask

    q, qt, qm = encode(questions)
    p, pt, pm = encode(passages)
    sims = (qt @ pt.transpose(1, 2)).masked_fill(~pm[:, None, :], -1)
    best = sims.max(2).values
    coverage = (best * qm).sum(1) / qm.sum(1).clamp_min(1)
    intent = torch.tensor([intent_features(a, b) for a, b in zip(questions, passages)])
    return torch.cat([q * p, (q - p).abs(), intent, (q * p).sum(1, keepdim=True), coverage[:, None]], 1)


def answer_fit(question, text):
    """Match the type of evidence requested, without using topic-specific facts."""
    q, p = question.lower(), text.lower()
    def match(pattern, value):
        return bool(re.search(pattern, value))
    cues = [
        (r"^when\b", r"\b(?:1[89]|20)\d\d\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b"),
        (r"price|cost\b|fee\b", r"[$£₹€]|\b(dollars?|rupees?|usd|inr|free|euros?)\b"),
        (r"how long|duration", r"\b(seconds?|minutes?|hours?|days?|weeks?|months?|years?)\b"),
        (r"how many|number of", r"\b\d+(?!\d|%)\b"),
        (r"^why|caus", r"\b(because|caus\w*|due to|result\w*|when|led to|makes?)\b"),
        (r"compare|differ|which| vs ", r"\b(than|while|whereas|unlike|compared|contrast)\b"),
        (r"benefit|advantage|help", r"\b(reduc\w*|improv\w*|increas\w*|save\w*|allow\w*|enable\w*)\b"),
        (r"^does|^can ", r"\b(did not|cannot|not tested|only|no evidence)\b"),
        (r"^what (is|are)|explain|how (does|do)", r"\b(is (a|an|the)|are (a|the)|to \w+|using|through|by|into|when|that|which|caus\w*|produc\w*|generat\w*)\b"),
        (r"^what (is|are)|explain|how (does|do)|^why", r"\b(was|were|popular|price|sales|costs?|visitors?|recent|last|survey|maintenance|needs?|requires?)\b")
    ]
    return [float(match(a,q) and match(b,p)) for a,b in cues]


def enriched(model, tokenizer, questions, passages):
    old = features(model, tokenizer, questions, passages)
    extra = torch.tensor([answer_fit(q,p) for q,p in zip(questions, passages)])
    return torch.cat([old, extra], 1)


def score(model, tokenizer, question, passages):
    weights = json.loads(WEIGHTS.read_text())
    encode = enriched if weights.get("version") == 2 else features
    x = encode(model, tokenizer, [question] * len(passages), passages)
    return ((x @ torch.tensor(weights["coefficients"])) / weights["scale"]).softmax(0).tolist()


def train():
    from transformers import AutoModelForSeq2SeqLM, AutoTokenizer
    torch.manual_seed(42)
    torch.set_num_threads(4)
    tokenizer = AutoTokenizer.from_pretrained(ROOT / "model", local_files_only=True)
    model = AutoModelForSeq2SeqLM.from_pretrained(ROOT / "model", local_files_only=True)
    model.eval().requires_grad_(False)
    with (ROOT / "research_qa.tsv").open(encoding="utf8") as f:
        rows = list(csv.DictReader(f, delimiter="\t"))
    with (ROOT / "ranking.tsv").open(encoding="utf8") as f:
        examples = list(csv.DictReader(f, delimiter="\t"))
    old_count = sum(row['split']=='eval' for row in examples)
    with (ROOT / "reasoning-pairs.tsv").open(encoding="utf8") as f:
        examples.extend(csv.DictReader(f, delimiter="\t"))
    baseline = json.loads((ROOT/'model'/'ranker-v1.json').read_text())
    rng = random.Random(42)
    triples = []
    for i, row in enumerate(rows):
        for j in rng.sample([j for j in range(len(rows)) if j != i], 3):
            triples.append((row["question"], row["evidence"], rows[j]["evidence"]))
    for row in examples:
        if row["split"] == "train":
            triples.append((row["question"], row["good"], row["poor"]))
    holdout = [(r["question"], r["good"], r["poor"]) for r in examples if r["split"] == "eval"]
    def differences(data):
        batches = []
        for i in range(0, len(data), 12):
            questions, good, poor = zip(*data[i:i+12])
            a, b = enriched(model, tokenizer, list(questions)*2, list(good+poor)).chunk(2)
            batches.append(a-b)
        return torch.cat(batches)
    print("Encoding", len(triples), "training pairs", flush=True)
    x, validation = differences(triples), differences(holdout)
    ranker = nn.Linear(x.size(1), 1, bias=False)
    nn.init.zeros_(ranker.weight)
    opt = torch.optim.AdamW(ranker.parameters(), lr=0.09)
    importance = torch.ones(len(x))
    importance[3*len(rows):] = 6
    for epoch in range(120):
        loss = (softplus(-ranker(x).flatten()) * importance).mean() + .0001 * ranker.weight.square().sum()
        opt.zero_grad()
        loss.backward()
        opt.step()
    with torch.no_grad():
        predictions = ranker(validation).flatten()
        old = torch.tensor(baseline['coefficients'])
        prior = validation[:, :len(old)] @ old
        report = dict(base="Aether FLAN-T5-small (frozen)", train_pairs=len(x), hard_pairs=len(x)-3*len(rows),
                      held_out=len(validation), cosine_correct=int((validation[:, len(old)-2]>0).sum()),
                      previous_correct=int((prior>0).sum()),
                      original_set=[int((p[:old_count]>0).sum()) for p in (prior,predictions)],
                      additional_set=[int((p[old_count:]>0).sum()) for p in (prior,predictions)],
                      ranker_correct=int((predictions>0).sum()), loss=round(loss.item(), 5))
        weights = dict(version=2, coefficients=ranker.weight.flatten().tolist(), scale=max(0.1, ranker(x).abs().mean().item()))
    print(report, flush=True)
    if report['ranker_correct'] <= report['previous_correct'] or report['original_set'][1] < report['original_set'][0]:
        raise RuntimeError('Candidate did not improve validation')
    WEIGHTS.write_text(json.dumps(weights), encoding="utf8")
    (ROOT / "ranking-report.json").write_text(json.dumps(report, indent=2), encoding="utf8")


if __name__ == "__main__":
    train()
