# Aether AI · Deep Research Analyst

A Quackathon research assistant that turns a question into a downloadable evidence brief with numbered source links. Connect Produck, enter a question and select the arrow to search.

The Node server discovers and calls routes through Produck MCP. Exa and Tavily supply web material, OpenAlex supplies scholarly papers and Wikipedia adds background when the topic matches an article. Sources are merged by URL. A missing provider is reported alongside available results.

The browser uses a query-weighted TextRank algorithm to select relevant passages from returned snippets and abstracts. It groups the excerpts by angle and links each to its original source. The result is extractive and may omit context. Use **Download brief** for a text copy with references.

## Optional local answers

Run `git lfs pull` to fetch the model. Create a Python environment with `python -m venv .venv` and install dependencies with `.venv\Scripts\python.exe -m pip install -r requirements.txt` on Windows or `.venv/bin/python -m pip install -r requirements.txt` on macOS and Linux.

The base checkpoint is FLAN-T5-small, previously fine-tuned on 244 examples including synthetic variations. The encoder and decoder rank up to six passages. A separate decoder LoRA in model/reply.safetensors generates short English replies for the first two candidate passages. Aether uses a reply only when it matches the final lead source and passes conservative checks on wording, qualifiers and numbers. Otherwise the original excerpt stays visible. The Python process stays warm for ten idle minutes.

Run `python coach.py` to retrain the adapter from the installed checkpoint. This overwrites the adapter and report. It trains 229,376 parameters for four epochs on 96 examples from dialogue.tsv and research_qa.tsv. See reply-report.json for raw generations on 16 separate prompts. The sentence and keyword check rose from 10 to 14 passes. This is a formatting and coverage check. For example, the funding question passed despite a nonsensical reply. The application rejects that reply. The model can still omit context. Read the linked passage for important decisions.

To continue training from the installed model, run `python finetune.py --output ../candidate` with the environment activated. The published run started from commit `2c33611`. The command writes a separate checkpoint for review. Refit the ranker after changing the active checkpoint.

## Research question types

Open **Fact check** to compare each cited excerpt with similar passages from other sites. Confidence describes text overlap, not proof of correctness or independent authorship. Different numbers or directions trigger review. **Research this claim** saves the report and requests a new Produck search after confirmation.

The decision assistant scores priorities you assign to evidence. It excludes flagged passages. Explore source groups by clicking chart bars, download the text brief, or open the desired sections and use Print / PDF. Save up to eight reports in this browser. Saved reports contain questions and excerpts, so remove sensitive reports on shared devices. Reopening a snapshot does not refresh it.

Ask for a comparison, pros and cons, an explanation, or recent research on any topic. Common Hinglish phrases such as “kaise kaam karta hai” are recognized. Answers retain the language of their sources. Comparisons require evidence mentioning both subjects. Use the follow-up field to explore the same sources or the main search field for a new topic.

Aether displays publication dates when supplied by the provider. For current questions it requires publication within the past 365 days, or the current year when only a year is known. For today's questions it requires today's publication date in UTC. It also screens for stale years in statistics, even on newly published pages. Explicit historical years are handled separately. Undated explanatory background can still appear on general topics. These checks are heuristic and cannot establish that a result is the latest available worldwide. The source list includes retrieved material beyond the excerpts selected for the answer.

Run `node research-checks.mjs` for offline checks of parsing, comparison coverage, missing facts, excerpt offsets and follow-ups.

An explanation request such as “Elaborate solar panel” searches for the underlying topic. If matching passages are available, the report starts with a definition and explains the mechanism before discussing limitations. “Elaborate” or “elborate” alone reuses the previous topic and looks for unused excerpts in this report. Local model scoring uses cached evidence for up to 30 minutes. If no new evidence is available, try a more specific search.

Run `python ranker.py` in the activated environment to train the relevance layer and write `model/ranker.json` and `ranking-report.json`. The 248 training pairs include 192 mismatched negatives plus 56 hand-written contrasts. The new ranker preferred the intended passage in 21 of 24 small English development comparisons, up from 17 for the previous ranker. Cosine similarity alone scored 18. These examples informed feature design and measure passage selection only. See reasoning-pairs.tsv for the extra cases and model/ranker-v1.json for the previous weights.

## Train the ranking

Run `node train.mjs` to fit the default pairwise logistic ranking model and update the weights embedded in app.js. It learns which passages are more informative from 36 synthetic sentence pairs. On ten separate hand-authored test pairs, it preferred the intended sentence eight times, tied once and missed once. This small English test measures writing cues, not source validity or general accuracy.

Rate individual excerpts with **Useful** or **Not useful**, then select **Re-rank findings**. A new search also applies the feedback. Re-ranking uses the existing sources without additional API calls. Click a selected rating again to undo it.

The browser fits a regularised logistic regression using source type, numbers, limitations, overview language, passage length and query overlap. Its weights adjust TextRank scores within evidence categories. Explicitly rejected passages are excluded for that question. Ratings express preferences, not factual correctness.

The latest 200 ratings, including their questions, URLs and excerpts, stay in browser local storage. **Clear research ratings** resets this model. Use both positive and negative examples across multiple questions to teach it your preferences.

## Run locally

Use Node.js 24 with built-in SQLite. Run `node server.mjs` in the project folder and open [Aether](http://127.0.0.1:4328/). Windows users can also double-click `Start Aether.cmd`.

## Free searches and personal keys

The quota display reports available searches. A configured sponsor key stays unverified until a live request succeeds. Connecting a personal key verifies the router handshake. Cached results never update the verification timestamp. A failed search offers an explicit return to the previous report, and reconnecting does not resubmit the question.

SQLite is the primary counter. A signed HttpOnly receipt also records completed sponsored searches for the same visitor and IST date. If a replacement instance starts with an empty database, it can recover that count when the browser returns both cookies and the sponsor key is unchanged. Missing cookies, key rotation or an older receipt can prevent complete recovery. For durable quotas use persistent storage or a shared database. A receipt cannot restore personal sessions or cached research.

[Deploy to Render](https://render.com/deploy?repo=https://github.com/umangsingh0907-ui/AETHER-AI) uses the free Docker web service in `render.yaml`. Enter the sponsor key only in Render's secret field. Render supplies the public origin. The free instance can sleep and uses ephemeral storage, so restarts can reset daily counters and personal sessions. Keep an eye on the shared Produck balance.

For Docker, use a Git LFS checkout with the full model. Build with `docker build -t aether .` and pass the public HTTPS origin and secrets at runtime. The container listens on port 7860 and uses /state for quota data. Mount persistent storage there to retain counts across rebuilds. Hugging Face Docker Spaces automatically supply the host. Use the direct HTTPS app URL for cookies and the standalone UI. A free Space can sleep and its local storage can reset.

Set `PRODUCK_API_KEY` as a server secret to sponsor five successful new searches or deadline checks per browser each day. Without that secret, users connect their own keys. Never put a key in frontend code or Git. For public hosting, set `AETHER_ORIGIN` to the public HTTPS origin and forward the original Host header. The app listens on `PORT` or `AETHER_PORT`. Use one Node process and a persistent writable file for `AETHER_USAGE_DB` (default `aether-usage.sqlite`).

Free use resets at midnight Asia/Kolkata. Counts use an anonymous cookie and persist in SQLite. A browser can reset this identifier by clearing cookies, so this is a convenience limit, not a guaranteed spending cap. One search may use several provider credits. Repeated matching queries in the same browser and mode use a ten-minute memory cache while available. Follow-ups on existing evidence use local scoring.

After the limit, a new search prompts for a personal Produck key. Connect it and repeat the search. Personal mode uses that key until disconnection, server restart or 30 minutes of inactivity. Disconnect to use the free quota again. Switching modes keeps counters separate. Run `node access-checks.mjs` to exercise these flows with simulated providers and no credit usage.

The optional **Opportunities** tab ranks listings using local preferences and relevance feedback. Save a result and open **My plan** to track preparation tasks. Sample listings are fictional. Plans stay in the current browser. Deadline checks require page access and can fail independently of search.

## Produck integration

Choose **Connect Produck** and enter a [Produck API key](https://agentic.tryproduck.com/quickstart) locally. The server keeps the entered key in memory. Disconnect or stop the server to clear it. Keep credentials out of Git.

The server checks for the hosted MCP router's search and execute tools. It attempts to discover search routes for Exa and Tavily, run both searches and merge results by URL. Provider access may require separate credentials. Live searches send the query to external services.

For temporary gateway errors or timeouts, Aether retries the MCP handshake once. If setup is still unavailable it checks Produck REST discovery. A failed read-only tool request can fall back to the equivalent REST call. Authorization errors are surfaced directly. Results show which paths used fallback. If both routes fail, the search may still be unavailable. Run `node research-checks.mjs` to simulate these failures offline.

The **Solid-state batteries** query has been tested with live results from all four research providers. Availability and rankings may vary.

### Chat and fresh reports

"In short" reuses the current answer. "Latest updates" asks before starting a new Produck search. Exact dates are publication dates, not event dates. Some providers may return no dated evidence.

The default model runs locally. Optional GPT synthesis requires setting both OPENAI_API_KEY and AETHER_GPT_MODEL on the server, using a Chat Completions model with JSON mode. Keep credentials out of the repository. Enabling this sends questions and selected public excerpts to OpenAI, billed separately from Produck. Disclose this to users before deploying. Limit spending at the provider. The app filters invalid citation numbers and unsupported numbers, but cannot guarantee factual accuracy. Failed requests fall back to local ranking or linked passages.

## What-If Lab

Open the lab below the research bar, or launch it from a comparison report. Report labels transfer automatically. Enter your own prices in a single currency for the same time period. Each plan has one fixed fee and a constant per-unit rate. The graph marks break-even and tests whether a 20% change in usage changes the recommendation. Download the assumptions and results as text. The starting prices are illustrative.

The research bar can solve eight structured question types locally. A small classifier trained on 128 phrases selects a calculation or ordering routine. Arithmetic and ordering use explicit rules. Unsupported questions can still go to Produck. Try “Price 1200 with 20% discount then 18% GST”, “500 g at 90 or 1 kg at 160, which is cheaper?”, “Percentage change from 75 to 60”, or “Ria is faster than Sam. Sam is faster than Tom. Who is fastest?”. Use single-word names for ranking. Verify that the displayed steps match your inputs.

Run `node reason-train.mjs` to rebuild the classifier and `node reason-checks.mjs` to check the local reasoning and lab.

## Challenge a finding

Choose a cited passage in Challenge Mode and confirm **Find counterevidence**. Aether sends a focused search through its existing Produck Exa and Tavily integration. This may consume credits. It compares excerpts from up to three other sites with the original. Similar language, different figures and opposite wording are review signals. They cannot prove a claim true or false. Save the report after a challenge to keep the comparison locally.

The **Decision stress test** recalculates your score after excluding each contributing site. A flagged passage is excluded from the score. **What changed?** compares links and selected passages with a saved report or the previous version after a refresh. **Source timeline** sorts publication dates with undated items last. **Copy with citations** includes the cited links. Use **Preview or copy manually** when clipboard access is restricted. These four tools run on existing evidence.

Run `node research-checks.mjs` for offline tests including conflicting claims, excluded sites, comparison links and saved challenge results.

### Evidence Radar

Choose **Scan saved sources** in Challenge Mode to compare all cited claims with snippets from this report and other reports saved in this browser. The scan deduplicates links, shows shared terms, and suggests what to verify next, including figures missing from the matched passages. It makes no network requests. Local matches stay separate from the live results. These are textual clues, not independent fact verification.

If a live search times out, the last successful result remains visible with its original timestamp and a local scan opens automatically. A refresh can use Produck credits or return a cached result. Select **Save research** to keep updated evidence.

### Answer modes

Use **Auto** to try supported local problems first. **Local reasoning** keeps your main prompt on the device and asks for more detail if the format is unsupported. **Deep research** routes the question to source search. Enter sends a question. Shift+Enter adds a line. Open the sidebar to access saved reports and the What-If Lab.

Local routines now also support ratios, arithmetic and weighted means, constant speed problems and short logical deductions. They use constrained English formats, including “All cats are mammals. Milo is a cat. Is Milo a mammal?” and “Divide 240 in the ratio 1:2:3”. Use explicit inputs and check the calculation steps. The base language model stays frozen during passage-ranking training.

### Research beyond answers. Explore consequences.

Optional GPT output is constrained to source selection. Aether checks the returned text against each cited passage, with a narrow exception for simple count answers. Rejected output falls back to local ranking or the original excerpts. Even a verbatim passage can be irrelevant or omit context, so check the linked source before relying on it.

Open a cited report and choose a reference claim. The Butterfly Effect Engine lets you rename three variables and adjust a starting percentage and two signed pass-through rates. A 20% change with −60% and 80% pass-through produces −12% and −9.6%. These values illustrate your assumptions. The tool does not infer causality from articles.

Select Trace this claim to open the Claim Mutation Tracker. It compares matching passages from the report, saved research and Produck Challenge Mode results against one reference. Dates order the comparisons. Number and wording differences are cues for manual review and cannot establish copying. Opening the tools uses no new API credits. Review in Challenge Mode lets you choose whether to run a new search. Save research keeps the inputs locally. Download includes tools you opened.
