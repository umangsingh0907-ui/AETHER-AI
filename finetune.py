"""Continue fine-tuning all FLAN-T5 parameters for evidence-grounded answers."""
import argparse
import csv
import json
import random
from pathlib import Path
import torch
from language import ROOT, OUTPUT, prompt, AutoModelForSeq2SeqLM, AutoTokenizer

# Handwritten development cases. None are used for gradient updates.
CHECKS = [
    ("How many tickets were sold?", "The hall seats 900 people. The theatre sold 412 tickets.", "412"),
    ("Where did the workshop take place?", "The team planned the event in Oslo. The workshop took place in Lisbon.", "Lisbon"),
    ("What caused the outage?", "A broken switch caused the outage. Repairs took two hours.", "switch"),
    ("How much did the fare rise?", "The fare rose by 7 percent. Ridership grew by 2 percent.", "7"),
    ("When did the museum reopen?", "The museum closed in 2014 and reopened in 2018.", "2018"),
    ("Which material conducts heat better?", "Copper conducts heat better than wood.", "copper"),
    ("What powers the beacon?", "Wind powers the beacon. The tower is steel.", "wind"),
    ("What is a turbine?", "A turbine is a machine that turns fluid motion into rotation.", "rotation"),
    ("Why did the seedlings wilt?", "The seedlings wilted because the soil dried out.", "soil"),
    ("Who designed the exhibition?", "The exhibition opened on Friday.", "unknown"),
    ("How many boats arrived?", "Boats arrived from three different ports.", "unknown"),
    ("What was the rental fee?", "The bicycle was rented for two days.", "unknown"),
]


def data():
    def read(name):
        with (ROOT / name).open(encoding="utf8") as f:
            return list(csv.DictReader(f, delimiter="\t"))
    qa = read("research_qa.tsv")
    pairs = [r for r in read("ranking.tsv") if r["split"] == "train"]
    rows = [(r["question"], r["evidence"], r["answer"]) for r in qa]
    # Vary the position of the supporting passage to discourage first-line bias.
    for i, row in enumerate(pairs):
        for first in [True, False]:
            parts = [row["good"], row["poor"]]
            if not first:
                parts.reverse()
            rows.append((row["question"], " ".join(parts), row["good"]))
    for i, row in enumerate(qa):
        if "unknown" in row["answer"].lower():
            continue
        parts = [row["evidence"], pairs[i % len(pairs)]["poor"]]
        if i % 2:
            parts.reverse()
        rows.append((row["question"], " ".join(parts), row["answer"]))
    # Contrast related but insufficient evidence with a genuinely supported answer.
    # Each item appears with both kinds of context to avoid learning a question-only rule.
    for subject, place, year, count in [
        ("prototype", "Tokyo", 2021, 32), ("survey", "Kyoto", 2013, 84),
        ("trial", "Paris", 2015, 215), ("project", "Dublin", 2016, 56),
        ("experiment", "Delhi", 2023, 93), ("study", "Berlin", 2020, 128),
        ("pilot", "Cairo", 2024, 68), ("program", "Sydney", 2019, 42)
    ]:
        facts = [
            (f"Where was the {subject} launched?", f"The {subject} launched in {place}."),
            (f"When did the {subject} start?", f"The {subject} started in {year}."),
            (f"How many people joined the {subject}?", f"{count} people joined the {subject}."),
            (f"Who funded the {subject}?", f"The local council funded the {subject}."),
            (f"How much did the {subject} cost?", f"The {subject} cost {count * 5} dollars.")
        ]
        for i, (q, a) in enumerate(facts):
            other = facts[(i+2) % len(facts)][1]
            rows.extend([(q, other, "Unknown."), (q, a + " " + other, a)])
    return rows


@torch.inference_mode()
def evaluate(model, tok):
    model.eval()
    batch = tok([prompt(q, p) for q, p, _ in CHECKS], padding=True, return_tensors="pt")
    tokens = model.generate(**batch, max_new_tokens=48, num_beams=1, do_sample=False)
    answers = tok.batch_decode(tokens, skip_special_tokens=True)
    return [dict(question=q, expected_keyword=k, answer=a, match=k.lower() in a.lower())
            for (q, _, k), a in zip(CHECKS, answers)]


def run(out, base):
    if out.resolve() == base.resolve():
        raise ValueError("Choose a separate output folder")
    tok = AutoTokenizer.from_pretrained(base, local_files_only=True)
    model = AutoModelForSeq2SeqLM.from_pretrained(base, use_safetensors=True, local_files_only=True)
    model.requires_grad_(True)
    rows = data()
    params = sum(p.numel() for p in model.parameters() if p.requires_grad)
    print("Full fine-tuning", params, "parameters,", len(rows), "examples", flush=True)
    before = evaluate(model, tok)
    optimizer = torch.optim.AdamW(model.parameters(), lr=2e-5, foreach=False)
    rng = random.Random(42)
    history = []
    best = (-1, float("-inf"))
    for epoch in range(3):
        rng.shuffle(rows)
        total = 0
        model.train()
        for i in range(0, len(rows), 8):
            group = rows[i:i+8]
            batch = tok([prompt(q, p) for q, p, a in group], padding=True, return_tensors="pt")
            labels = tok(text_target=[a for q,p,a in group], padding=True, return_tensors="pt").input_ids
            labels[labels == tok.pad_token_id] = -100
            optimizer.zero_grad(set_to_none=True)
            loss = model(**batch, labels=labels).loss
            if not torch.isfinite(loss):
                raise ValueError("Training diverged")
            loss.backward()
            if i == 0:
                assert all(p.grad is not None for p in model.parameters())
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            total += loss.item() * len(group)
            if i % 40 == 0:
                print(epoch+1, i, round(loss.item(), 3), flush=True)
        after = evaluate(model, tok)
        hits = sum(r["match"] for r in after)
        avg = round(total/len(rows), 4)
        history.append(dict(epoch=epoch+1, loss=avg, keyword_hits=hits))
        print(history[-1], flush=True)
        if (hits, -avg) > best:
            best = hits, -avg
            chosen = epoch+1
            selected = after
            model.save_pretrained(out, safe_serialization=True)
            tok.save_pretrained(out)
    report = dict(parameters=params, training_rows=len(rows), learning_rate=2e-5, batch=8,
                  epochs=history, selected_epoch=chosen, before=before, after=selected)
    (out / "full-training.json").write_text(json.dumps(report, indent=2), encoding="utf8")
    print("Keyword hits", sum(r["match"] for r in before), "->", best[0], flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", type=Path, default=OUTPUT)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    run(args.output, args.base)
