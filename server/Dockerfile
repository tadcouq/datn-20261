FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@10.19.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY patches patches
COPY server/package.json server/package.json
RUN pnpm install --frozen-lockfile
COPY server server
RUN pnpm --filter @studysnap/server exec prisma generate && pnpm --filter @studysnap/server build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
      fonts-dejavu-core \
      fonts-liberation \
      libreoffice-core \
      libreoffice-impress \
      poppler-utils \
      tesseract-ocr \
      tesseract-ocr-eng \
      tesseract-ocr-vie \
    && rm -rf /var/lib/apt/lists/*
# Fail the build, not the first upload, if a deck tool is missing.
RUN for bin in soffice pdfinfo pdftoppm pdftotext tesseract; do \
      command -v "$bin" >/dev/null || { echo "missing deck tool: $bin" >&2; exit 1; }; \
    done \
    && soffice --version \
    && pdfinfo -v 2>&1 | head -n 1
# Claude Agent (server, admin-only tutor): pinned Claude Code CLI. The login (credentials and
# .claude.json) lives in the claude-home volume at CLAUDE_CONFIG_DIR; sign in from /admin.
# The runtime stays off unless CLAUDE_AGENT_ENABLED=true.
ENV CLAUDE_CONFIG_DIR=/home/node/.claude
RUN npm install -g @anthropic-ai/claude-code@2.1.311 \
    && claude --version \
    && mkdir -p /home/node/.claude \
    && chown node:node /home/node/.claude
# Codex (server tutor runtime): pinned CLI; its login lives in the codex-home volume at CODEX_HOME.
# The runtime stays off unless CODEX_AGENT_ENABLED=true.
ENV CODEX_HOME=/home/node/.codex
RUN npm install -g @openai/codex@0.163.0 \
    && codex --version \
    && mkdir -p /home/node/.codex \
    && chown node:node /home/node/.codex
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/server/node_modules ./server/node_modules
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/server/prisma ./server/prisma
COPY --from=build /app/server/package.json ./server/package.json
USER node
EXPOSE 3000
CMD ["sh", "-c", "cd server && ./node_modules/.bin/prisma migrate deploy && node dist/main.js"]
