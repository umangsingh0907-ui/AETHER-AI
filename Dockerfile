FROM node:24-bookworm-slim AS node
FROM python:3.11-slim-bookworm
COPY --from=node /usr/local/bin/node /usr/local/bin/node
RUN apt-get update && apt-get install -y --no-install-recommends libstdc++6 libgomp1 ca-certificates && rm -rf /var/lib/apt/lists/* \
    && useradd -m -u 1000 aether && mkdir -p /app /state && chown aether:aether /app /state
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir torch==2.8.0 --index-url https://download.pytorch.org/whl/cpu \
    && pip install --no-cache-dir -r requirements.txt
COPY --chown=aether:aether model/ ./model/
COPY --chown=aether:aether app.js index.html style.css server.mjs produck.mjs language.py ranker.py ./
USER aether
ENV PORT=7860 AETHER_USAGE_DB=/state/aether-usage.sqlite HF_HUB_OFFLINE=1 PYTHONDONTWRITEBYTECODE=1
RUN node --check server.mjs && node --check app.js && node --check produck.mjs \
    && python -c "from language import OUTPUT,AutoModelForSeq2SeqLM,AutoTokenizer; AutoTokenizer.from_pretrained(OUTPUT); AutoModelForSeq2SeqLM.from_pretrained(OUTPUT, use_safetensors=True)"
EXPOSE 7860
CMD ["sh","-ec","space=${HF_SPACE_HOST:-${SPACE_HOST:-}}; if [ -n \"$space\" ]; then export AETHER_ORIGIN=https://${space%%,*}; fi; exec node server.mjs"]
