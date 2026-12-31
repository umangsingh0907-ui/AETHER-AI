<div align="center">

# Aether AI

### Research beyond answers. Explore consequences.

**[Open the live app](https://aether-ai-quackathon.onrender.com/)** · [53-second video walkthrough](https://github.com/umangsingh0907-ui/AETHER-AI/raw/refs/heads/main/docs/aether-demo.mp4) · [Quackathon write-up](docs/quackathon.md) · [Run locally](#run-locally)

Built for Quackathon with Produck MCP and Codex

</div>

[![Aether AI homepage with the research composer and no-key demo](docs/home.png)](https://aether-ai-quackathon.onrender.com/)

**How do rising petrol prices affect fuel consumption?** An average can hide differences between households. Aether lets you read the passages behind an answer, compare what different publishers say and test what would follow from your own assumptions.

## Try it in one minute

Open [Aether AI](https://aether-ai-quackathon.onrender.com/) and select **Explore a cited report**. The demo uses two saved excerpts and requires no account or API key.

1. **Read the brief.** Open the numbered links to see what PBS News and the e61 Institute actually published. Check the publication dates before treating a finding as current.
2. **Change an assumption.** Open **Butterfly Effect Engine** and move the fuel price slider to **+50%**. With the example rates of −30% and +80%, the model gives **−15%** for distance driven and **−12%** for fuel consumption. These are illustrative calculations. The articles do not establish those rates.
3. **Trace the claim.** Select **Trace this claim** to compare the reference with the other excerpt. Both discuss household fuel use. One describes a difference between income groups, while the other describes how researchers measured consumption.
4. **Look for exceptions.** Choose **Review in Challenge Mode**, then **Scan saved sources** for a free local comparison. A new counterevidence search requires confirmation and can use Produck credits.

## Inside a research brief

### Follow each citation

Aether links the answer to individual passages. Expand the original passage, inspect the publication date or ask a follow-up about the same evidence. **Download brief** saves a text copy with references and the analyses you opened.

![Saved fuel-price report with the research question, answer, publication date and linked evidence](docs/report.png)

### Butterfly Effect Engine

Name three variables and adjust how much of each change carries into the next step. A negative rate reverses the direction. The sliders update locally, so you can explore several scenarios without running another search.

![Butterfly Effect Engine showing fuel price, distance driven and fuel consumption](docs/scenario.png)

### Claim Mutation Tracker

Pick a reference passage to see related excerpts, source links and differences in numbers, dates, negation and certainty words. A match means the passages share relevant language. Check their populations, definitions and time periods before concluding they disagree.

![Claim Mutation Tracker comparing excerpts from two publishers with dates and source links](docs/tracker.png)

## How Aether uses Produck

| Stage | What happens |
| --- | --- |
| Retrieve | The [Node server](server.mjs) sends research queries through the [Produck MCP router](produck.mjs). Exa and Tavily supply web results, OpenAlex supplies scholarly material and Wikipedia adds background when available. |
| Rank | Aether merges duplicate URLs and ranks passages by relevance. An optional local FLAN-T5 model can rerank evidence and propose a short answer. |
| Investigate | Challenge Mode can request counterevidence from Exa and Tavily. The browser compares saved passages, calculates scenarios and displays source links. |
| Recover | For temporary failures, Aether retries the MCP connection and can use Produck REST. If a refresh fails, it can show a clearly labelled copy of the same research query for up to one hour in the same visitor session and quota day. |

**Limits.** Search results may contain only excerpts or abstracts. A missing match does not rule out conflicting evidence. The tracker cannot establish who copied whom. The scenario engine does not infer causality from a citation.

## Run locally

Use **Node.js 24** with built-in SQLite. The saved demo and basic research interface work without Python or model weights.

```sh
git clone https://github.com/umangsingh0907-ui/AETHER-AI.git
cd AETHER-AI
node server.mjs
```

Open [localhost:4328](http://127.0.0.1:4328/). On Windows you can also launch `Start Aether.cmd`.

- **Live research** — Select **Connect Produck** and use a [personal Produck key](https://agentic.tryproduck.com/quickstart). Personal keys stay in server memory until disconnection, restart or 30 minutes of inactivity.
- **Sponsored searches** — Set `PRODUCK_API_KEY` in the server environment to offer five successful new searches or deadline checks per browser per day. The allowance resets at midnight in India. Visitors can switch to their own key. Keep secrets out of Git and browser code.
- **Hosting** — [Deploy to Render](https://render.com/deploy?repo=https://github.com/umangsingh0907-ui/AETHER-AI) with the included [Dockerfile](Dockerfile) and [blueprint](render.yaml). Use persistent storage for quota counts if they must survive redeploys.

## Verify the build

Run these checks from the repository root. They use local fixtures and simulated provider responses.

```sh
node research-checks.mjs
node reason-checks.mjs
node access-checks.mjs
```

The checks cover citation mapping, freshness, claim comparisons, scenario calculations, quota isolation and gateway failures. For the optional Python model, fetch the weights with Git LFS, follow the [model setup](docs/technical-guide.md#optional-local-answers) and run `node local-checks.mjs` with the Python environment active.

See the [technical guide](docs/technical-guide.md) for training data, evaluation limits, local reasoning, saved reports and deployment details.
