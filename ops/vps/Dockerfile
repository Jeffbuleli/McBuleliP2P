FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
ARG NEXT_PUBLIC_APP_URL=https://mcbuleli.com
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
# NEXT_PUBLIC_* must be present at build time (inlined into the client bundle)
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY
ARG NEXT_PUBLIC_ACADEMY_LIVE_BASE_URL=https://live.mcbuleli.org
ENV NEXT_PUBLIC_ACADEMY_LIVE_BASE_URL=$NEXT_PUBLIC_ACADEMY_LIVE_BASE_URL
ARG NEXT_PUBLIC_ACADEMY_LIVE_EMBED=false
ENV NEXT_PUBLIC_ACADEMY_LIVE_EMBED=$NEXT_PUBLIC_ACADEMY_LIVE_EMBED
ARG NEXT_PUBLIC_PI_MAINNET_DONATE_ENABLED=0
ENV NEXT_PUBLIC_PI_MAINNET_DONATE_ENABLED=$NEXT_PUBLIC_PI_MAINNET_DONATE_ENABLED
ARG NEXT_PUBLIC_PI_MAINNET_DONATE_AMOUNT=1
ENV NEXT_PUBLIC_PI_MAINNET_DONATE_AMOUNT=$NEXT_PUBLIC_PI_MAINNET_DONATE_AMOUNT
ARG NEXT_PUBLIC_PI_TESTNET_DONATE_AMOUNT=1
ENV NEXT_PUBLIC_PI_TESTNET_DONATE_AMOUNT=$NEXT_PUBLIC_PI_TESTNET_DONATE_AMOUNT
ARG NEXT_PUBLIC_PI_TESTNET_CLAIM_ENABLED=0
ENV NEXT_PUBLIC_PI_TESTNET_CLAIM_ENABLED=$NEXT_PUBLIC_PI_TESTNET_CLAIM_ENABLED
ARG NEXT_PUBLIC_PI_TESTNET_CLAIM_AMOUNT=1
ENV NEXT_PUBLIC_PI_TESTNET_CLAIM_AMOUNT=$NEXT_PUBLIC_PI_TESTNET_CLAIM_AMOUNT
# Cap Node heap during next build (override on 1.6 GiB host via compose build arg).
ARG NODE_BUILD_MAX_OLD_SPACE_SIZE=2048
ENV NODE_OPTIONS=--max-old-space-size=${NODE_BUILD_MAX_OLD_SPACE_SIZE}
ARG NEXT_BUILD_SKIP_TYPECHECK=0
ENV NEXT_BUILD_SKIP_TYPECHECK=$NEXT_BUILD_SKIP_TYPECHECK
RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
# A2U Claim (pi-backend) — ensure traced in standalone output
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/pi-backend ./node_modules/pi-backend
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/stellar-sdk ./node_modules/stellar-sdk
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/axios ./node_modules/axios

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
