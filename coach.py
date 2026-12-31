"""Train a local decoder LoRA for concise, evidence-grounded answers."""
import csv
import json
import random
import re
import torch
from torch import nn
from safetensors.torch import load_file, save_file
from language import ROOT, OUTPUT, prompt, AutoModelForSeq2SeqLM, AutoTokenizer

WEIGHTS = OUTPUT / "reply.safetensors"


class Adapter(nn.Module):
    enabled = True
    def __init__(self, layer):
        super().__init__()
        self.base = layer
        self.down = nn.Linear(layer.in_features, 8, bias=False)
        self.up = nn.Linear(8, layer.out_features, bias=False)
        nn.init.zeros_(self.up.weight)

    def forward(self, x):
        if not self.enabled:
            return self.base(x)
        return self.base(x) + 2 * self.up(self.down(x))


def attach(model):
    model.requires_grad_(False)
    for name, layer in list(model.decoder.named_modules()):
        if name.endswith(('.q', '.v')):
            model.decoder.set_submodule(name, Adapter(layer))
    return {k: v for k, v in model.named_parameters() if v.requires_grad}


def restore(model):
    params = attach(model)
    weights = load_file(str(WEIGHTS))
    assert params.keys() == weights.keys()
    with torch.no_grad():
        for name, param in params.items():
            param.copy_(weights[name])
    model.eval()
    layers = [layer for layer in model.decoder.modules() if isinstance(layer, Adapter)]
    for layer in layers:
        layer.enabled = False
    return layers


def supported(reply, passage):
    """Accept conservative sentence reductions, leaving the source visible otherwise."""
    if not reply.endswith('.') or len(reply) >= len(passage) or len(reply.split()) < 4:
        return False
    # Dropping a qualifier or the second side of a contrast could reverse a claim.
    if re.search(r"\b(no|not|never|without|unknown|unreported|unless|if|but|except|however|may|might|could|would|should|possibly|estimated?|approximately|up to|at least|at most|only|likely|projected|expected|reportedly|allegedly)\b|n['’]t", passage, re.I):
        return False
    def numbers(s):
        return re.findall(r'[$£€₹]?\d+(?:[.,]\d+)*%?', s)
    if numbers(reply) != numbers(passage):
        return False
    def words(s):
        return re.findall(r"[\w'-]+", s.casefold())
    original, reduced = words(passage), words(reply)
    if not reduced or len(reduced) < 0.4 * len(original):
        return False
    # Require a contiguous span, or a simple passive-to-active conversion.
    units = r'\b(?:percent|million|billion|thousand|kg|km|miles|hours?|minutes?|days?|years?|rupees?|dollars?|per|each)\b'
    if re.findall(units, reply.lower()) != re.findall(units, passage.lower()):
        return False
    if original[:len(reduced)] == reduced:
        return True
    match = re.fullmatch(r"(.+?) was (\w+ed) by ([\w '-]+)\.", passage, re.I)
    if match:
        subject, verb, actor = match.groups()
        return reduced == words(f"{actor} {verb} {subject}")
    return False


@torch.inference_mode()
def compose(model, tokenizer, layers, question, passages):
    if not layers or re.search(r'\b(vs|versus|compare|differences|drawbacks|latest|today)\b', question, re.I):
        return []
    batch = [(question, p, '') for p in passages[:2]]
    if not batch:
        return []
    try:
        for layer in layers:
            layer.enabled = True
        tokens = model.generate(**inputs(tokenizer, batch), max_new_tokens=45,
                                num_beams=1, no_repeat_ngram_size=4)
        replies = tokenizer.batch_decode(tokens, skip_special_tokens=True)
        return [r if supported(r, p) else None for r, p in zip(replies, passages)]
    finally:
        for layer in layers:
            layer.enabled = False


def inputs(tokenizer, rows):
    return tokenizer([prompt(q, e) for q, e, _ in rows], padding=True,
                     truncation=True, max_length=384, return_tensors='pt')


@torch.inference_mode()
def evaluate(model, tokenizer, rows):
    model.eval()
    results = []
    for i in range(0, len(rows), 8):
        batch = rows[i:i+8]
        tokens = model.generate(**inputs(tokenizer, batch), max_new_tokens=45,
                                num_beams=1, no_repeat_ngram_size=4)
        for (q, evidence, keys), reply in zip(batch, tokenizer.batch_decode(tokens, skip_special_tokens=True)):
            complete = len(reply.split()) >= 3 and reply.endswith('.')
            hits = all(k.lower() in reply.lower() for k in keys.split('|'))
            results.append(dict(question=q, evidence=evidence, reply=reply, required=keys,
                                passed=complete and hits))
    return results


def rows_from(name):
    with (ROOT / name).open(encoding='utf-8') as f:
        return list(csv.reader(f, delimiter='\t'))[1:]


def train():
    torch.manual_seed(42)
    rng = random.Random(42)
    tokenizer = AutoTokenizer.from_pretrained(OUTPUT, local_files_only=True)
    model = AutoModelForSeq2SeqLM.from_pretrained(OUTPUT, local_files_only=True)
    params = attach(model)
    rows = rows_from('research_qa.tsv') + rows_from('dialogue.tsv')
    tests = rows_from('reply-checks.tsv')
    assert not {r[1] for r in rows} & {r[1] for r in tests}
    print(len(rows), 'examples', len(tests), 'checks', flush=True)
    report = dict(parameters=sum(v.numel() for v in params.values()), examples=len(rows),
                  before=evaluate(model, tokenizer, tests), losses=[])
    print('Before:', sum(r['passed'] for r in report['before']), flush=True)
    optimizer = torch.optim.AdamW(params.values(), lr=0.0015)
    for epoch in range(4):
        rng.shuffle(rows)
        model.train()
        model.encoder.eval()
        total = 0
        for i in range(0, len(rows), 8):
            batch = rows[i:i+8]
            labels = tokenizer(text_target=[r[2] for r in batch], padding=True, return_tensors='pt').input_ids
            labels[labels == tokenizer.pad_token_id] = -100
            optimizer.zero_grad(set_to_none=True)
            loss = model(**inputs(tokenizer, batch), labels=labels).loss
            loss.backward()
            nn.utils.clip_grad_norm_(params.values(), 1, error_if_nonfinite=True)
            optimizer.step()
            total += loss.item() * len(batch)
        report['losses'].append(round(total/len(rows), 4))
        print('Epoch', epoch+1, report['losses'][-1], flush=True)
    report['after'] = evaluate(model, tokenizer, tests)
    print('After:', sum(r['passed'] for r in report['after']), flush=True)
    (ROOT / 'reply-report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    save_file({k: v.detach().contiguous() for k, v in params.items()}, str(WEIGHTS))


if __name__ == '__main__':
    train()
