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


def score(model, tokenizer, question, passages):
    weights = json.loads(WEIGHTS.read_text())
    x = features(model, tokenizer, [question] * len(passages), passages)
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
            a, b = features(model, tokenizer, list(questions)*2, list(good+poor)).chunk(2)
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
        report = dict(base="Aether FLAN-T5-small (frozen)", train_pairs=len(x), hard_pairs=len(x)-3*len(rows),
                      held_out=len(validation), cosine_correct=int((validation[:, -2]>0).sum()),
                      ranker_correct=int((predictions>0).sum()), loss=round(loss.item(), 5))
        weights = dict(coefficients=ranker.weight.flatten().tolist(), scale=max(0.1, ranker(x).abs().mean().item()))
    WEIGHTS.write_text(json.dumps(weights), encoding="utf8")
    (ROOT / "ranking-report.json").write_text(json.dumps(report, indent=2), encoding="utf8")
    print(report, flush=True)


if __name__ == "__main__":
    train()
