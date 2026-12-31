# syntax=docker/dockerfile:1
FROM node:24-bookworm@sha256:2eff7bfe375e165896a9398f15ec98647a1882909c9fb31fca16dd3e1dfe3624 AS build
WORKDIR /src
COPY apps/vault/dependencies/ /locks/
# Validate the reviewed candidate before materializing it. Git on Windows
# may have checked out these text files with CRLF line endings.
RUN cd /locks && find . -type f -exec sed -i 's/\r$//' {} + && sha256sum --strict -c SHA256SUMS && \
    mkdir -p /src/apps/vault && cp -r apps package*.json /src/apps/vault/
COPY apps/vault/forge/package*.json apps/vault/forge/
RUN --mount=type=cache,target=/root/.npm \
    cd apps/vault && npm ci --ignore-scripts --no-fund --no-audit && \
    cd forge && npm ci --ignore-scripts --no-fund --no-audit
COPY packages/card-providers/ packages/card-providers/
COPY packages/shared-contracts/ packages/shared-contracts/
COPY apps/vault/tsconfig.base.json apps/vault/
COPY apps/vault/apps/server/ apps/vault/apps/server/
COPY apps/vault/apps/web/ apps/vault/apps/web/
# The counted version from scripts/app-version.py. Without it the app shows MAJOR.MINOR.0.
ARG KARTOTEK_VERSION=
RUN cd apps/vault && cp -r /locks/apps . && \
    for pkg in ../../packages/shared-contracts apps/server; do \
      node node_modules/typescript/bin/tsc -p "$pkg/tsconfig.build.json" || exit 1; done && \
    cd apps/web && node ../../node_modules/vite/bin/vite.js build
COPY apps/vault/forge/ apps/vault/forge/
COPY docs/forge-license-review/ docs/forge-license-review/
COPY docs/distribution-notices/ docs/distribution-notices/
COPY docs/forge-dependency-integrity.tsv docs/forge-dependency-integrity.tsv
COPY scripts/ scripts/
RUN node scripts/collect-third-party-notices.mjs web && \
    cd apps/vault/forge && npm run build:manifold && cd ../../.. && \
    node scripts/collect-third-party-notices.mjs forge && \
    python3 scripts/assemble-forge.py && node scripts/build-forge-workspace.mjs && \
    cp -r apps/vault/forge/build/workspace apps/vault/apps/web/dist/forge
ARG KARTOTEK_DISTRIBUTION=0
RUN --mount=type=cache,target=/root/.npm \
    cd apps/vault && npm ci --omit=dev --workspace @mana-vault/server --ignore-scripts --no-fund --no-audit && \
    cd ../.. && \
    if [ "$KARTOTEK_DISTRIBUTION" = 1 ]; then python3 scripts/collect-canvas-sources.py; fi && \
    node scripts/collect-third-party-notices.mjs runtime

FROM node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS runtime
# The pack's Windows exporter targets x86-64. Keep the ARM64 application build native.
RUN if [ "$(dpkg --print-architecture)" = amd64 ]; then \
    apt-get update && apt-get install -y --no-install-recommends \
      git ca-certificates python3 python3-pil libseccomp2 wine wine64 fonts-wine libgl1 \
      xvfb xauth fonts-liberation fontconfig && rm -rf /var/lib/apt/lists/*; fi
COPY deploy/mse/*.py /opt/kartotek/mse/
WORKDIR /src/apps/vault
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 DATABASE_PATH=/data/kartotek.sqlite SCRYFALL_DATA_PATH=/data/default-cards.json
RUN mkdir /data && chown node:node /data && chmod 700 /data

FROM runtime
ARG KARTOTEK_VERSION=
ENV KARTOTEK_VERSION=$KARTOTEK_VERSION
COPY --from=build /src/packages/card-providers/*.mjs /src/packages/card-providers/
COPY --from=build /src/packages/shared-contracts/dist/ /src/packages/shared-contracts/dist/
COPY --from=build /src/packages/shared-contracts/package.json /src/packages/shared-contracts/
COPY --from=build /src/apps/vault/node_modules/ node_modules/
COPY --from=build /src/apps/vault/apps/server/package.json apps/server/
COPY --from=build /src/apps/vault/apps/server/dist/ apps/server/dist/
COPY --from=build /src/apps/vault/apps/web/dist/ apps/web/dist/
COPY --from=build /src/build/runtime-notices/ /usr/share/kartotek/third-party/
COPY deploy/local/start.mjs .
# Retain native base-image notices and an exact Debian binary/source package inventory.
RUN mkdir -p /usr/share/kartotek/third-party && \
    dpkg-query -W -f='${binary:Package}\t${Version}\t${source:Package}\t${source:Version}\n' > /usr/share/kartotek/third-party/debian-packages.tsv
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=4 CMD ["node","apps/server/dist/index.js","-healthcheck"]
CMD ["node","start.mjs"]
