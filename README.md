<div align="center">

# AETHER AI

### Research beyond answers. Explore consequences.

**[Open AETHER](https://aether-ai-quackathon.onrender.com/) · [Feature guide](#feature-guide) · [How Produck fits in](#how-aether-uses-produck) · [Run locally](#run-locally)**

Built for Quackathon by **Umang Singh · UGP3ICE** with Produck MCP and Codex

</div>

## What is Aether AI?

Aether is a **deep research and decision assistant**. It turns a question into a cited brief, shows where the evidence disagrees and lets you test how much your conclusion depends on a particular source or assumption.

## Four tools for the hardest part of research

| Question | Tool | What you can do |
| --- | --- | --- |
| **Did the claim change?** | Claim Mutation Tracker | Follow a statement across publishers. Catch a reversed trend, a swapped figure or a change in certainty, then inspect the original wording. |
| **What could prove me wrong?** | Challenge Mode | Pick the claim your decision depends on. Look for exceptions in saved evidence or request a fresh counterevidence search. |
| **What have I missed?** | Evidence Radar | Connect passages across your saved research. Find gaps before spending another search credit. |
| **What happens next?** | Butterfly Effect Engine | Model a chain of consequences. Adjust each assumption and watch the direction and scale of the result change. |

**Take the decision one step further.** Weight your priorities, remove one publisher at a time and see whether the recommendation survives. Use What-If Lab to find the usage level where two cost options switch places.

[![Aether AI homepage with the research composer and no-key demo](docs/home.png)](https://aether-ai-quackathon.onrender.com/)

## Feature guide

### 01 · From a question to a cited brief

| Feature | What it does | Why it helps |
| --- | --- | --- |
| **Auto, Deep research and Local reasoning** | Auto tries supported local problems first. Deep research searches external sources. Local reasoning keeps the main prompt on your device. | Choose when you need fresh evidence and when a calculation is enough. |
| **Multi-source research** | Searches web articles, academic records and background material through Produck, merges duplicate links and ranks relevant passages. | Read different kinds of evidence in one place and spend less time switching tabs. |
| **Explanations, comparisons and trade-offs** | Organizes available passages around the question, including mechanisms, competing options, benefits and drawbacks. | Spot which side of a comparison still lacks evidence. |
| **Follow-up questions** | Ask for a shorter answer, a deeper explanation or another angle within the current report. Request a fresh search for updates. | Keep the context and reuse sources without paying for a new search on every follow-up. |
| **Step-by-step reasoning** | Solves supported problems involving percentages, ratios, averages, unit costs, travel time and logical ordering. | Check the intermediate steps and catch a mistaken input. |

### 02 · Inspect the evidence behind every conclusion

| Feature | What it does | Why it helps |
| --- | --- | --- |
| **Citations and source breakdown** | Opens the passage behind a numbered reference and shows which retrieved sources were cited. | See where a claim came from and how much of the available evidence shaped the answer. |
| **Fact check and evidence confidence** | Compares wording across publishers and flags differences in figures, direction or negation for review. | Direct your attention to claims that deserve a closer read. Agreement alone cannot establish truth. |
| **Claim Mutation Tracker** | Compares related excerpts against a selected reference and highlights changes in numbers, dates and certainty words. | Notice when a tentative finding becomes a confident headline or when a number loses context. |
| **Challenge Mode** | Searches for exceptions and counterevidence to one selected passage through Exa and Tavily. | Test the part of an argument you most depend on. |
| **Evidence Radar** | Scans the current brief and saved reports locally, groups matching passages and suggests gaps to investigate. | Reuse earlier research and decide whether a paid search is worth it. |
| **Source timeline and freshness** | Orders dated sources, separates undated material and warns when the evidence may be too old for a current question. | Distinguish a recent publication from an older finding. |
| **What changed?** | Compares links and selected passages against a saved report or an earlier version after refresh. | Review the differences without rereading both reports from scratch. |

### 03 · Find the assumptions that can change a decision

| Feature | What it does | Why it helps |
| --- | --- | --- |
| **Decision assistant** | In a two-option comparison, assign weights to priorities and link each one to a cited passage. Flagged passages are excluded from scoring. | Make your priorities explicit and show which evidence supports each choice. |
| **Decision stress test** | Recalculates the score with each contributing publisher removed in turn. | Find out whether your preferred option depends on a single source. |
| **Butterfly Effect Engine** | Models a starting change and two downstream effects. Edit the variables, direction and percentage passed to each step. | Explore how a small change could grow, shrink or reverse under your assumptions. |
| **What-If Lab** | Compares fixed and per-unit costs, charts the break-even point and tests a 20% shift in usage. | See when a subscription becomes cheaper than paying as you go. Download the calculation for review. |

> **How to read a result**
>
> A citation shows what a publisher said. A decision score reflects the priorities you chose. A scenario shows what follows if your assumptions hold. Each answers a different question.

### 04 · Build a research library and turn findings into action

| Feature | What it does | Why it helps |
| --- | --- | --- |
| **Feedback and re-ranking** | Rate passages and re-rank existing findings using feedback stored in the browser. Clear ratings whenever you want. | Teach Aether which passages you find useful without running another search. |
| **Opportunity discovery** | Finds hackathons, internships and scholarships and ranks matches using your interests, location and experience. | Build a relevant shortlist instead of sorting through every listing. |
| **Deadline checks and My plan** | Reads the linked listing for deadline language, distinguishes application, registration and submission dates when available, and lets you track preparation tasks. | Catch conflicting dates early and keep track of what remains. Confirm important dates with the organizer. |
| **Saved research** | Keeps up to eight report snapshots in the current browser, including selected claims and scenario inputs. | Resume an investigation or compare it with a later update. |
| **Copy, download and print** | Copy an answer with citations, download a text brief or print an expanded report to PDF. | Share the evidence behind a recommendation in a format your team can use. |

### 05 · See where the evidence is strongest

| Check | What Aether examines | Why it matters |
| --- | --- | --- |
| **Evidence balance** | Counts claims with a similar passage on another site. Keeps conflicting passages visible alongside supporting ones. | See how much of the brief still needs corroboration. |
| **Publisher grouping** | Groups related subdomains in common cases and distinguishes many hosted sites and DOI registrants. | Repeated coverage carries less weight. A domain alone cannot establish independence. |
| **Measurement checks** | Compares signs, currencies, percentages, percentage points, energy and power units, and which subject a number belongs to. | Catch changes that a simple list of numbers would miss. |
| **Geographic scope** | Checks for differences between recognized country names in related passages. | Avoid applying a finding to the wrong population. |
| **Publication precision** | Preserves available date detail and treats stable measurements differently from time-sensitive claims. | See when a source is too old for a current question. |
| **Answer selection** | Prioritizes matching proportions for percentage questions. Checks optional GPT selections against the cited passage, with a narrow exception for simple counts. | Unsupported selections fall back to local ranking or excerpts. |
| **Claim attribution** | Keeps passages tied to their original citations across the brief and review tools. | Locate the source even when multiple publishers use the same wording. |

### 06 · Keep control of access and recovery

- **Connection status.** Aether distinguishes a configured sponsor key from a successful live request. Cached answers do not refresh verification.
- **Report recovery.** Return to the previous report explicitly after a failed search. Reconnecting preserves the brief without resubmitting your question.
- **Quota recovery.** A signed browser receipt can help recover same-day sponsored usage after a restart if both cookies and the sponsor key remain available. Personal sessions and cached reports still depend on server storage.

- **Start without a key.** The interactive demo uses saved passages. Local calculations, scenario changes and saved-source scans run without new Produck calls.
- **Know when a search costs credits.** The hosted app offers five sponsored searches or deadline checks per browser each day while sponsor credits are available. You can connect your own key after that.
- **Keep working during interruptions.** Aether can show partial provider results and clearly labelled cached research for a recently repeated query. A new topic still needs live access.
- **Control local data.** Saved briefs and feedback stay in the browser. Live searches send the query to Produck and its providers. Remove sensitive snapshots from shared devices.

## Who is it for?

| If you're… | Aether helps you… | What you leave with |
| --- | --- | --- |
| A student or researcher | Compare papers with web coverage and check which dates, claims and caveats survive the comparison. | A brief with passages you can trace back to their sources. |
| A founder or product team | Weigh two options and see whether losing one source changes the recommendation. | A decision you can explain to a teammate, including where it is fragile. |
| A journalist or analyst | Follow a statistic across publishers and look for a change in wording, certainty or scope. | A shortlist of claims to check before publishing. |
| A hackathon participant or job seeker | Find opportunities that match your skills, inspect deadline details and track preparation. | A personal shortlist with next steps. |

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

## Guided demo and examples

[Watch the narrated feature tour · 3 min 10 sec](https://github.com/umangsingh0907-ui/AETHER-AI/raw/refs/heads/main/docs/aether-feature-tour.mp4) · [53-second walkthrough](docs/aether-demo.mp4) · [Quackathon write-up](docs/quackathon.md)

### How small wording changes affect a claim

These illustrative comparisons show what Aether looks for when reviewing related passages.

| First passage | Second passage | What to check |
| --- | --- | --- |
| Growth was +20%. | Growth was −20%. | The sign reversed. Aether also recognizes written signs such as “minus”. |
| The rate rose 5%. | The rate rose 5 percentage points. | Relative growth and a change in the rate have different meanings. |
| Solar 30%, wind 20%. | Solar 20%, wind 30%. | The numbers match as a set, but the subjects have swapped. |
| Capacity reached 50 MW. | Output reached 50 MWh. | Power and energy measure different things. |
| The study covered India. | The study covered Australia. | The findings may apply to different populations. |

These checks flag differences for review. Open the citations to decide whether the passages actually disagree.

## Can we trust a predicted 12% drop in fuel use?

Imagine a headline claiming that a **50% petrol price rise** will cut every household’s fuel use by **12%**. Where did that number come from?

| 1 · Evidence | 2 · Simulate | 3 · Verdict |
| --- | --- | --- |
| One excerpt reports different consumption growth across income groups. The other describes how researchers used transaction data to study households. | Assume driving responds at −30% of the price change and fuel use responds at +80% of the driving change. | The calculation gives **−12%**. Neither excerpt establishes this response for every household. |

```text
Petrol price       Distance driven       Fuel consumption
   +50%   × −0.30  →    −15%    × 0.80   →    −12%
```

**[Run the guided demo](https://aether-ai-quackathon.onrender.com/)** → **Explore a cited report** → **Simulate** → **Run scenario**. Change the last rate to 40% and the result becomes **−6%**. The evidence stays the same. Only the assumption changed. This walkthrough uses saved excerpts and needs no key.

## Try it in one minute

Open [Aether AI](https://aether-ai-quackathon.onrender.com/) and select **Explore a cited report**. The demo uses two saved excerpts and requires no account or API key.

1. **Read the brief.** Open the numbered links to see what PBS News and the e61 Institute actually published. Check the publication dates before treating a finding as current.
2. **Change an assumption.** Choose **Simulate** and **Run scenario**. The Butterfly Effect Engine opens with the example rates. Change one slider, then return to **Verdict** to compare your result with the original example.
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

## Video chapters

[Watch the full tour](https://github.com/umangsingh0907-ui/AETHER-AI/raw/refs/heads/main/docs/aether-feature-tour.mp4) · [English subtitles](docs/aether-feature-tour.srt)

- 00:00  AETHER AI
- 00:08  Choose how to ask
- 00:15  Follow the search
- 00:23  Inspect the answer
- 00:33  Ask a follow-up
- 00:41  See the steps
- 00:49  Weigh the evidence
- 00:57  Claim Mutation Tracker
- 01:07  Challenge Mode
- 01:15  Evidence Radar
- 01:22  What changed?
- 01:30  Butterfly Effect Engine
- 01:41  Test the assumption
- 01:51  Decision assistant
- 01:59  Decision stress test
- 02:05  What-If Lab
- 02:13  Personalize results
- 02:19  Find opportunities
- 02:26  Deadlines and My plan
- 02:35  Keep the evidence
- 02:43  Control your searches
- 02:53  Recover your work
- 03:02  Try AETHER AI
