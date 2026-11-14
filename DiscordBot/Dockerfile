# Build MoonSec as a self-contained Linux binary so the runtime image does not need .NET.
FROM mcr.microsoft.com/dotnet/sdk:9.0 AS moonsec-build
WORKDIR /src
COPY MoonSec/MoonsecDeobfuscator.csproj MoonSec/
COPY MoonSec/src/ MoonSec/src/
RUN dotnet publish MoonSec/MoonsecDeobfuscator.csproj \
    -c Release -r linux-x64 --self-contained true \
    -p:PublishSingleFile=true -o /out

# Pin the upstream WeAreDevs engine to the exact commit used by Wearedevs/setup.sh.
FROM alpine:3.21 AS wearedevs-engine
ARG WEAREDEVS_COMMIT=c07ee55e8c7a5c3b2498ff6ead6e8d85c40b6ff4
RUN apk add --no-cache git ca-certificates \
    && git clone --filter=blob:none https://github.com/prostone4/Prometheus-Deobfuscator.git /engine \
    && git -C /engine checkout --detach "$WEAREDEVS_COMMIT" \
    && rm -rf /engine/.git

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production \
    TOOLS_ROOT=/app/tools \
    MOONSEC_EXECUTABLE=/app/tools/moonsec/MoonsecDeobfuscator \
    WEAREDEVS_ENGINE_DIR=/app/tools/Wearedevs/engine \
    LUAOBFUSCATOR_DIR=/app/tools/LuaObfuscator \
    RBX_LOL_DIR=/app/tools/rbx.lol

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       python3 openjdk-17-jre-headless ca-certificates libgcc-s1 libgssapi-krb5-2 libicu72 libssl3 libstdc++6 tzdata zlib1g \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY DiscordBot/package.json DiscordBot/package-lock.json ./
RUN npm ci --omit=dev
COPY --chown=node:node DiscordBot/src ./src
COPY --chown=node:node DiscordBot/vendor ./vendor
COPY --chown=node:node LuaObfuscator/ /app/tools/LuaObfuscator/
COPY --chown=node:node rbx.lol/ /app/tools/rbx.lol/
COPY --from=wearedevs-engine --chown=node:node /engine/ /app/tools/Wearedevs/engine/
COPY --from=moonsec-build --chown=node:node /out/ /app/tools/moonsec/
COPY --chown=node:node MoonSec/LICENSE /app/licenses/MoonSec-LICENSE

USER node
CMD ["node", "src/index.js"]
