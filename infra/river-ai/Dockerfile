FROM node:22-alpine
WORKDIR /app
RUN npm init -y && npm install --omit=dev --no-audit --no-fund pg@8.16.3
COPY server/river-ai-standalone.mjs ./server/river-ai-standalone.mjs
COPY server/river-ai-worker.mjs ./server/river-ai-worker.mjs
COPY server/river-ai-rescue-network.mjs ./server/river-ai-rescue-network.mjs
COPY infra/river-ai/schema.sql ./infra/river-ai/schema.sql
COPY infra/river-ai/worker-queue.sql ./infra/river-ai/worker-queue.sql
COPY lib/riverSSAI/agentsRegistry.mjs ./lib/riverSSAI/agentsRegistry.mjs
COPY lib/riverSSAI/router.mjs ./lib/riverSSAI/router.mjs
COPY lib/riverFactory ./lib/riverFactory
COPY scripts/rivercommander-enqueue.mjs ./scripts/rivercommander-enqueue.mjs
COPY docs/RIVERSPEND_MASTER_KNOWLEDGE.md ./docs/RIVERSPEND_MASTER_KNOWLEDGE.md
RUN mkdir -p /var/lib/rivercommander && chown node:node /var/lib/rivercommander
ENV NODE_ENV=production
USER node
EXPOSE 8787
CMD ["node","server/river-ai-standalone.mjs"]
