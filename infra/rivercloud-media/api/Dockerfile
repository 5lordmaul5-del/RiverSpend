FROM node:22-bookworm-slim

ENV NODE_ENV=production
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg ca-certificates tini \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --omit=dev --no-audit --no-fund
COPY . .
RUN useradd --system --uid 10001 --create-home rivercloud \
 && mkdir -p /work \
 && chown -R rivercloud:rivercloud /app /work
USER rivercloud
VOLUME ["/work"]
ENTRYPOINT ["/usr/bin/tini","--"]
CMD ["node","server.mjs"]
