"""Fine-tune and run Aether's small English evidence-to-answer model."""
import argparse
import csv
import json
import os
import random
import sys
from pathlib import Path

import torch
from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT / "model"
torch.set_num_threads(min(6, os.cpu_count() or 1))
torch.manual_seed(42)


def prompt(question, evidence):
    return f"Answer the question in one sentence using the context.\nQuestion: {question}\nContext: {evidence}\nAnswer:"


@torch.inference_mode()
def grounded_scores(model, tokenizer, question, passages):
    """Score complete source sentences with both encoder and decoder.

    Subtract a context-only copy baseline so fluent sentences do not win
    just because they are easy to repeat. Never display unconstrained guesses.
    """
    from ranker import score
    prior = torch.tensor(score(model, tokenizer, question, passages))
    prompts = [prompt(q, p) for q in (question, "") for p in passages]
    inputs = tokenizer(prompts, padding=True, truncation=True, max_length=384, return_tensors="pt")
    labels = tokenizer(text_target=passages * 2, padding=True, truncation=True,
                       max_length=160, return_tensors="pt").input_ids
    mask = labels.ne(tokenizer.pad_token_id)
    labels[~mask] = -100
    decoded = model.prepare_decoder_input_ids_from_labels(labels=labels)
    logits = model(**inputs, decoder_input_ids=decoded, use_cache=False).logits
    nll = torch.nn.functional.cross_entropy(logits.transpose(1, 2), labels, reduction="none")
    asked, neutral = (nll.sum(1) / mask.sum(1).clamp_min(1)).chunk(2)
    evidence = ((neutral - asked) * 3).softmax(0)
    return (0.6 * prior + 0.4 * evidence).tolist()


@torch.inference_mode()
def answer(model, tokenizer, question, evidence):
    model.eval()
    inputs = tokenizer(prompt(question, evidence), return_tensors="pt", max_length=480, truncation=True)
    tokens = model.generate(**inputs, max_new_tokens=80, num_beams=3, no_repeat_ngram_size=4)
    return tokenizer.decode(tokens[0], skip_special_tokens=True).strip()


def evaluate(model, tokenizer):
    checks = [
        ("Why did the classroom cool down?", "The blinds blocked direct sunlight from entering the classroom.", "sunlight"),
        ("How many residents took part?", "The team surveyed 147 residents in three districts.", "147"),
        ("What caused the train delay?", "Flooding near the station delayed the train.", "flood"),
        ("What was the price?", "The new product is available in three colors. No price was reported.", "price"),
        ("Which vehicle was faster?", "The tram took 10 minutes and the bus took 20 minutes.", "tram"),
    ]
    rows = []
    for question, evidence, expected in checks:
        reply = answer(model, tokenizer, question, evidence)
        rows.append(dict(question=question, evidence=evidence, reply=reply, keyword=expected,
                         keyword_found=expected in reply.lower()))
    return rows


def train(base):
    tokenizer = AutoTokenizer.from_pretrained(base)
    model = AutoModelForSeq2SeqLM.from_pretrained(base, use_safetensors=True)
    with (ROOT / "research_qa.tsv").open(encoding="utf-8") as source:
        rows = list(csv.DictReader(source, delimiter="\t"))
    model.requires_grad_(True)
    params = sum(p.numel() for p in model.parameters() if p.requires_grad)
    print(f"Training {params:,} parameters on {len(rows)} examples", flush=True)
    before = evaluate(model, tokenizer)
    print("Before", [r["reply"] for r in before], flush=True)
    optimizer = torch.optim.AdamW(model.parameters(), lr=3e-5, foreach=False)
    rng = random.Random(42)
    losses = []
    model.train()
    for epoch in range(3):
        rng.shuffle(rows)
        total = 0
        for i in range(0, len(rows), 4):
            batch = rows[i:i+4]
            inputs = tokenizer([prompt(r["question"], r["evidence"]) for r in batch],
                               padding=True, return_tensors="pt")
            labels = tokenizer(text_target=[r["answer"] for r in batch], padding=True,
                               return_tensors="pt").input_ids
            labels[labels == tokenizer.pad_token_id] = -100
            optimizer.zero_grad(set_to_none=True)
            loss = model(**inputs, labels=labels).loss
            if not torch.isfinite(loss):
                raise ValueError("Nonfinite training loss")
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            total += loss.item() * len(batch)
        losses.append(round(total / len(rows), 4))
        print("Epoch", epoch+1, "loss", losses[-1], flush=True)
    after = evaluate(model, tokenizer)
    print("After", [r["reply"] for r in after], flush=True)
    model.save_pretrained(OUTPUT, safe_serialization=True)
    tokenizer.save_pretrained(OUTPUT)
    metrics = dict(base="google/flan-t5-small", parameters=params, examples=len(rows),
                   training_loss=losses, before=before, after=after)
    (ROOT / "training-report.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--train", action="store_true")
    parser.add_argument("--base", default="google/flan-t5-small")
    args = parser.parse_args()
    if args.train:
        train(args.base)
    else:
        tokenizer = AutoTokenizer.from_pretrained(OUTPUT, local_files_only=True)
        model = AutoModelForSeq2SeqLM.from_pretrained(OUTPUT, local_files_only=True, use_safetensors=True)
        model.eval()
        for line in sys.stdin.buffer:
            data = json.loads(line.decode("utf-8"))
            values = grounded_scores(model, tokenizer, data["question"], data["passages"])
            result = {"scores": values}
            # Keep both halves of comparisons and trade-offs together.
            question = data["question"]
            if question.lower().startswith(("who ", "when ", "where ", "how many ", "how much ", "what year ")):
                passage = data["passages"][values.index(max(values))]
                short = answer(model, tokenizer, question, passage)
                if 2 <= len(short) < min(120, len(passage)) and short in passage:
                    result["short"] = short
            print(json.dumps(result, allow_nan=False), flush=True)
