# Aether AI · Deep Research Analyst

A Quackathon research assistant that turns a question into a downloadable evidence brief with numbered source links. Try **Solid-state batteries** in Research after connecting Produck.

The Node server discovers and calls routes through Produck MCP. Exa and Tavily supply web material, OpenAlex supplies scholarly papers and Wikipedia adds background when the topic matches an article. Sources are merged by URL. A missing provider is reported alongside available results.

The browser uses a query-weighted TextRank algorithm to select relevant passages from returned snippets and abstracts. It groups the excerpts by angle and links each to its original source. The result is extractive and may omit context. Use **Download brief** for a text copy with references.

## Run locally

Use Node.js 22 or 24. Run `node server.mjs` in the project folder and open [Aether](http://127.0.0.1:4328/). Windows users can also double-click `Start Aether.cmd`.

The optional **Opportunities** tab ranks listings using local preferences and relevance feedback. Choose **Python internships**, save a sample result and open **My plan** to track preparation tasks. Sample listings are fictional. Plans stay in the current browser. Deadline checks require page access and can fail independently of search.

## Produck integration

Choose **Connect Produck** and enter a [Produck API key](https://agentic.tryproduck.com/quickstart) locally. The server keeps the entered key in memory. Disconnect or stop the server to clear it. Keep credentials out of Git.

The server checks for the hosted MCP router's search and execute tools. It attempts to discover search routes for Exa and Tavily, run both searches and merge results by URL. Provider access may require separate credentials. Live searches send the query to external services.

If the router rejects a tool request, Aether can retry through Produck REST and shows which steps used that fallback. A provider failure still allows the other provider's results to appear.

The **Solid-state batteries** query has been tested with live results from all four research providers. Availability and rankings may vary.
