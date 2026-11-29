# 联村品牌设计确权平台 · 生产镜像
# 构建：docker compose build ；国内网络可加 --build-arg NPM_REGISTRY=https://registry.npmmirror.com
ARG NODE_IMAGE=node:22-bookworm-slim

FROM ${NODE_IMAGE} AS base
ARG DEBIAN_MIRROR=""
RUN if [ -n "$DEBIAN_MIRROR" ]; then sed -i "s#deb.debian.org#${DEBIAN_MIRROR}#g" /etc/apt/sources.list.d/debian.sources; fi \
 && apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates fonts-wqy-zenhei tzdata \
 && rm -rf /var/lib/apt/lists/*
ENV TZ=Asia/Shanghai
WORKDIR /app

# 依赖
FROM base AS deps
ARG NPM_REGISTRY=https://registry.npmjs.org
ARG PRISMA_ENGINES_MIRROR=""
ENV PRISMA_ENGINES_MIRROR=${PRISMA_ENGINES_MIRROR}
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm config set registry ${NPM_REGISTRY} && npm ci --no-audit --no-fund

# 构建（也作为迁移 / 种子脚本的工具镜像）
FROM deps AS tools
COPY . .
RUN npx prisma generate && npx next build
# 迁移 + 种子；种子写入的文件归属运行用户（UID 1001），否则应用无法写入同一目录
CMD ["sh", "-c", "npx prisma migrate deploy && npx tsx prisma/seed.ts && mkdir -p /app/data && chown -R 1001:1001 /app/data"]

# 运行
FROM base AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN groupadd -g 1001 app && useradd -u 1001 -g app -M -s /usr/sbin/nologin app && mkdir -p /app/data && chown app:app /app/data
COPY --from=tools --chown=app:app /app/.next/standalone ./
COPY --from=tools --chown=app:app /app/.next/static ./.next/static
COPY --from=tools --chown=app:app /app/public ./public
USER app
EXPOSE 3000
CMD ["node", "server.js"]
