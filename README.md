# Aether AI

A Quackathon prototype for finding student opportunities and tracking applications.

## Run locally

Use Node.js 22 or 24. Run `node server.mjs` in the project folder and open [Aether](http://127.0.0.1:4328/). Windows users can also double-click `Start Aether.cmd`.

Choose **Python internships**, save a sample result and open **My plan** to track preparation tasks. Sample listings are fictional. Plans stay in the current browser.

## Produck integration

Choose **Connect Produck** and enter a [Produck API key](https://agentic.tryproduck.com/quickstart) locally. The server keeps the entered key in memory. Disconnect or stop the server to clear it. Keep credentials out of Git.

The server checks for the hosted MCP router's search and execute tools. It attempts to discover search routes for Exa and Tavily, run both searches and merge results by URL. Provider access may require separate credentials. Live searches send the query to external services.

If the router rejects a tool request, Aether can retry through Produck REST and shows which steps used that fallback. A provider failure still allows the other provider's results to appear.

The sample search and planner have been browser-tested. A live search for **AI hackathons** returned six Exa links and six Tavily links via MCP. Results vary and may include directories. Check deadlines and eligibility on the original listings.
