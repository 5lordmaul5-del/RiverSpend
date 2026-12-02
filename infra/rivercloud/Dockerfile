FROM node:22.23.5-alpine3.23@sha256:6868d4695b947ee120bffaa463fecd68cde370d7bfec92955e7c8ac576b4f475
# Require the Alpine OpenSSL fixes present in the 3.23 repositories; fail the build if unavailable.
RUN apk add --no-cache --upgrade \
    'libcrypto3>=3.5.10-r0' \
    'libssl3>=3.5.10-r0' \
    'busybox>=1.37.0-r31' \
    'busybox-binsh>=1.37.0-r31' \
    'ssl_client>=1.37.0-r31'
WORKDIR /app
COPY --chown=node:node infra/rivercloud/rc34-proxy-api.mjs /app/infra/rivercloud/rc34-proxy-api.mjs
COPY --chown=node:node infra/rivercloud/oidc-jwt.mjs /app/infra/rivercloud/oidc-jwt.mjs
COPY --chown=node:node infra/rivercloud/rc34-group-role-map.mjs /app/infra/rivercloud/rc34-group-role-map.mjs
COPY --chown=node:node infra/rivercloud/json-duplicate-keys.mjs /app/infra/rivercloud/json-duplicate-keys.mjs
COPY --chown=node:node infra/rivercloud/queue.mjs /app/infra/rivercloud/queue.mjs
COPY --chown=node:node infra/rivercloud/engine.mjs /app/infra/rivercloud/engine.mjs
COPY --chown=node:node infra/rivercloud/rc11-state.mjs /app/infra/rivercloud/rc11-state.mjs
COPY --chown=node:node infra/rivercloud/rc13-identity.mjs /app/infra/rivercloud/rc13-identity.mjs
COPY --chown=node:node infra/rivercloud/rc17-atomic-lifecycle.mjs /app/infra/rivercloud/rc17-atomic-lifecycle.mjs
COPY --chown=node:node infra/rivercloud/approval-bound.mjs /app/infra/rivercloud/approval-bound.mjs
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /usr/local/bin/pnpm /opt/yarn-v1.22.22
RUN mkdir -p /data && chown node:node /data && chmod 700 /data
USER node
EXPOSE 8788
CMD ["node", "/app/infra/rivercloud/rc34-proxy-api.mjs"]
