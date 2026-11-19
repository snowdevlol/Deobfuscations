#!/bin/sh
# Executed ONLY inside a fresh user/mount/network/PID namespace by the adapter.
# Fail closed: no unsafe fallback if namespace, mounts or privilege drop fail.
set -eu
root=$1
plugin=$2
mode=${3:-candidate}
case "$plugin" in luraph_v15|ironbrew1) ;; *) exit 64 ;; esac
case "$mode" in candidate) set -- ;; trace) set -- --no-devirt ;; *) exit 64 ;; esac
mount --make-rprivate /
mkdir -p "$root/usr/lib" "$root/usr/bin" "$root/dev" "$root/work"
mount --bind /usr/lib "$root/usr/lib"
mount -o remount,bind,ro,nosuid,nodev "$root/usr/lib"
for bin in python3.11 setpriv prlimit; do
  test -f "/usr/bin/$bin"
  : > "$root/usr/bin/$bin"
  mount --bind "/usr/bin/$bin" "$root/usr/bin/$bin"
  mount -o remount,bind,ro,nosuid,nodev "$root/usr/bin/$bin"
done
ln -s python3.11 "$root/usr/bin/python3"
ln -s usr/lib "$root/lib"
if [ -d /usr/lib64 ]; then
  mkdir -p "$root/usr/lib64"
  mount --bind /usr/lib64 "$root/usr/lib64"
  mount -o remount,bind,ro,nosuid,nodev "$root/usr/lib64"
  ln -s usr/lib64 "$root/lib64"
fi
# Individual device only; no host /proc, /sys, /run, /home, /app or network.
: > "$root/dev/null"
mount --bind /dev/null "$root/dev/null"
ln -s work/tmp "$root/tmp"
cd "$root/work"
exec /usr/sbin/chroot "$root" /usr/bin/setpriv --bounding-set=-all --inh-caps=-all --ambient-caps=-all --no-new-privs \
  /usr/bin/prlimit --as=2147483648 --fsize=134217728 --nofile=128 --cpu=145 -- \
  /usr/bin/python3 -c 'import os,sys; sys.stderr.write("DYNAMIC_NAMESPACE_READY\n"); sys.stderr.flush(); os.execv(sys.executable, [sys.executable] + sys.argv[1:])' \
  /work/engine/deob.py /work/input.lua --obfuscator "$plugin" \
  --no-pypy --timeout 65 --budget 30 -o /work/result.luau "$@"
