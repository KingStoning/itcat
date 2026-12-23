FROM node:22-bookworm-slim
RUN --mount=type=secret,id=ca,mode=0444 export SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt; \
 if [ -f /run/secrets/ca ]; then export SSL_CERT_FILE=/run/secrets/ca; fi; \
 sed -i 's|http://deb.debian.org|https://deb.debian.org|g' /etc/apt/sources.list.d/debian.sources && \
 apt-get -o Acquire::https::CaInfo="$SSL_CERT_FILE" update && apt-get -o Acquire::https::CaInfo="$SSL_CERT_FILE" install -y --no-install-recommends chromium fonts-wqy-zenhei && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --chmod=644 package*.json ./
RUN --mount=type=secret,id=ca,mode=0444 if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; npm ci --no-audit --no-fund
COPY --chmod=644 results.mjs server.mjs index.html ./
USER node
EXPOSE 3000
CMD ["node","server.mjs"]
