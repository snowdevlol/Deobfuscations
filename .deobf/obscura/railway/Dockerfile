# Railway image for the Obscura deobfuscator.
# Build context: the directory holding deobfuscate.py (the `deobf/` package).
#
# The shipped tools/*.exe are Windows PE binaries and cannot run on Linux, so
# this image installs the official Linux Luau release into tools/linux. The
# download is best-effort: fetching and deobfuscating never require these
# tools, so a missing/unsupported build must not break the image.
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
 && if curl -fsSL -o /tmp/luau.zip \
        "https://github.com/luau-lang/luau/releases/download/${LUAU_VERSION}/luau-ubuntu.zip"; then \
      unzip -q /tmp/luau.zip -d tools/linux && chmod +x tools/linux/*; \
      for t in luau luau-compile luau-analyze luau-ast; do \
        ln -sf "/app/tools/linux/$t" "/usr/local/bin/$t"; \
      done; \
      (tools/linux/luau --version || true); \
    else \
      echo "luau binaries unavailable for this platform/arch; continuing without them"; \
    fi \
 && rm -f /tmp/luau.zip

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

RUN useradd --create-home --uid 10001 app && chown -R app:app /app
USER app

# The runtime deps are what the tool actually needs; the Luau binaries are optional.
HEALTHCHECK --interval=30s --timeout=10s --start-period=20s \
  CMD python -c "import lupa, luaparser" || exit 1

CMD ["python", "deobfuscate.py", "--help"]
