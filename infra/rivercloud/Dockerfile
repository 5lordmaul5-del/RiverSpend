FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY server/rivercloud-core.mjs ./server/rivercloud-core.mjs
USER node
EXPOSE 8780
CMD ["node", "server/rivercloud-core.mjs"]
