#!/bin/sh
# Run this dynamic engine only in a fresh Linux user/mount/PID/network namespace.
# No unsandboxed fallback: hosts without user namespaces must reject the job.
set -eu
if [ "$#" -lt 2 ] || [ "$#" -gt 3 ]; then echo 'LPH_ERROR=USAGE' >&2; exit 2; fi
engine=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
input=$1
output=$2
wall=${3:-125}
case "$wall" in ''|.|*[!0-9.]*|*.*.*) echo 'LPH_ERROR=USAGE' >&2; exit 2;; esac
if [ ! -r "$input" ] || [ ! -x "$engine/deobf/bin/luau" ] || [ ! -x "$engine/deobf/bin/luau-ast" ]; then
  echo 'LPH_ERROR=DEPENDENCY' >&2; exit 2
fi
if ! command -v unshare >/dev/null 2>&1 || ! command -v mount >/dev/null 2>&1 || [ ! -x /usr/sbin/chroot ]; then
  echo 'LPH_ERROR=ISOLATION_UNAVAILABLE' >&2; exit 2
fi
work=$(mktemp -d "${TMPDIR:-/tmp}/arena-lph.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT HUP INT TERM
mkdir -p "$work/jail" "$work/data"
cp -- "$input" "$work/data/input.luau"
# stdout comes only from the adapter; input stdout is consumed by the tracer.
unshare --user --map-root-user --mount --net --pid --fork --kill-child \
  /bin/sh "$engine/sandbox-phase.sh" "$engine" "$work" "$wall" || {
    echo 'LPH_ERROR=ENGINE_OR_ISOLATION' >&2; exit 2;
  }
result="$work/data/result.luau"
if [ ! -f "$result" ] || [ -L "$result" ]; then echo 'LPH_ERROR=NO_OUTPUT' >&2; exit 2; fi
# The parent enforces its own size cap before delivery as well.
size=$(wc -c < "$result")
if [ "$size" -le 0 ] || [ "$size" -gt 8388608 ]; then echo 'LPH_ERROR=OUTPUT_LIMIT' >&2; exit 2; fi
cp -- "$result" "$output"
