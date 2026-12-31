# Aether AI · Deep Research Analyst

A Quackathon research assistant that turns a question into a downloadable evidence brief with numbered source links. Connect Produck, enter a question and select the arrow to search.

The Node server discovers and calls routes through Produck MCP. Exa and Tavily supply web material, OpenAlex supplies scholarly papers and Wikipedia adds background when the topic matches an article. Sources are merged by URL. A missing provider is reported alongside available results.

The browser uses a query-weighted TextRank algorithm to select relevant passages from returned snippets and abstracts. It groups the excerpts by angle and links each to its original source. The result is extractive and may omit context. Use **Download brief** for a text copy with references.

## Optional local answers

Run `git lfs pull` to fetch the model. Create a Python environment with `python -m venv .venv` and install dependencies with `.venv\Scripts\python.exe -m pip install -r requirements.txt` on Windows or `.venv/bin/python -m pip install -r requirements.txt` on macOS and Linux.

The local FLAN-T5-small checkpoint was fine-tuned on 64 English examples. Aether shows linked excerpts first and sends up to two selected passages to a Python process that stays warm for ten idle minutes. Follow-ups reuse the report's sources. Local rewriting uses cached passages for up to 30 minutes. Wording checks compare vocabulary, numbers and negation. They cannot guarantee factual accuracy. Expand a supporting passage or open the original link to verify the context.

## Train the ranking

Run `node train.mjs` to fit the default pairwise logistic ranking model and update the weights embedded in app.js. It learns which passages are more informative from 36 synthetic sentence pairs. On ten separate hand-authored test pairs, it preferred the intended sentence eight times, tied once and missed once. This small English test measures writing cues, not source validity or general accuracy.

Rate individual excerpts with **Useful** or **Not useful**, then select **Re-rank findings**. A new search also applies the feedback. Re-ranking uses the existing sources without additional API calls. Click a selected rating again to undo it.

The browser fits a regularised logistic regression using source type, numbers, limitations, overview language, passage length and query overlap. Its weights adjust TextRank scores within evidence categories. Explicitly rejected passages are excluded for that question. Ratings express preferences, not factual correctness.

The latest 200 ratings, including their questions, URLs and excerpts, stay in browser local storage. **Clear research ratings** resets this model. Use both positive and negative examples across multiple questions to teach it your preferences.

## Run locally

Use Node.js 22 or 24. Run `node server.mjs` in the project folder and open [Aether](http://127.0.0.1:4328/). Windows users can also double-click `Start Aether.cmd`.

The optional **Opportunities** tab ranks listings using local preferences and relevance feedback. Save a result and open **My plan** to track preparation tasks. Sample listings are fictional. Plans stay in the current browser. Deadline checks require page access and can fail independently of search.

## Produck integration

Choose **Connect Produck** and enter a [Produck API key](https://agentic.tryproduck.com/quickstart) locally. The server keeps the entered key in memory. Disconnect or stop the server to clear it. Keep credentials out of Git.

The server checks for the hosted MCP router's search and execute tools. It attempts to discover search routes for Exa and Tavily, run both searches and merge results by URL. Provider access may require separate credentials. Live searches send the query to external services.

If the router rejects a tool request, Aether can retry through Produck REST and shows which steps used that fallback. A provider failure still allows the other provider's results to appear.

The **Solid-state batteries** query has been tested with live results from all four research providers. Availability and rankings may vary.
