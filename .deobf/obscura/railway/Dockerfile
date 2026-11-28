# Railway image for the Obscura deobfuscator.
# Build context: the directory holding deobfuscate.py (the `deobf/` package).
#
# Why: the shipped tools/*.exe are Windows PE binaries and cannot run on a
# Linux container, so this image installs the official Linux Luau release into
# tools/linux and exposes it on PATH. Nothing on the fetch/deobfuscate path
# needs it, but any caller now works unchanged.
FROM python:3.12-slim

ARG LUAU_VERSION=0.748
ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    LUAU_TOOLS_DIR=/app/tools/linux

RUN apt-get update \
 && apt-get install -y --no-install-recommends curl unzip ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

RUN mkdir -p tools/linux \
 && curl -fsSL -o /tmp/luau.zip \
      "https://github.com/luau-lang/luau/releases/download/${LUAU_VERSION}/luau-ubuntu.zip" \
 && unzip -q /tmp/luau.zip -d tools/linux \
 && rm /tmp/luau.zip \
 && chmod +x tools/linux/* \
 && for t in luau luau-compile luau-analyze luau-ast; do \
      ln -sf "/app/tools/linux/$t" "/usr/local/bin/$t"; \
    done \
 && (tools/linux/luau --version || true)

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

HEALTHCHECK --interval=30s --timeout=10s --start-period=20s \
  CMD python tools/launcher.py --selftest >/dev/null || exit 1

CMD ["python", "deobfuscate.py", "--help"]
