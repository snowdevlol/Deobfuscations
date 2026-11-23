#!/bin/sh
# Executed only inside the new user, PID, mount and network namespaces.
set -eu
engine=$1
job=$2
wall=$3
root="$job/jail"
# Setup failures are distinct from unsupported input or an engine crash.
# The parent still fails closed; this marker contains no submitted data.
trap 'echo LPH_ERROR=SETUP_FAILED >&2' EXIT
mount --make-rprivate /
mount -t tmpfs -o size=256m,nr_inodes=8192,nosuid,mode=755 tmpfs "$root"
mkdir -p "$root/usr/bin" "$root/usr/lib" "$root/usr/lib64" "$root/engine" "$root/work" "$root/dev" "$root/tmp"
ln -s usr/bin "$root/bin"
ln -s usr/lib "$root/lib"
ln -s usr/lib64 "$root/lib64"
# Expose only the interpreter, its standard library and runtime libraries, not
# /usr/local, /app, the repository, /home, /etc, credentials, or host /proc.
for program in env setpriv prlimit python3.11; do
  : > "$root/usr/bin/$program"
  mount --bind "/usr/bin/$program" "$root/usr/bin/$program"
  mount -o remount,bind,ro,nosuid,nodev "$root/usr/bin/$program"
done
ln -s python3.11 "$root/usr/bin/python3"
for lib in python3.11 x86_64-linux-gnu; do
  mkdir "$root/usr/lib/$lib"
  mount --bind "/usr/lib/$lib" "$root/usr/lib/$lib"
  mount -o remount,bind,ro,nosuid,nodev "$root/usr/lib/$lib"
done
mount --bind /usr/lib64 "$root/usr/lib64"
mount -o remount,bind,ro,nosuid,nodev "$root/usr/lib64"
mount --bind "$engine" "$root/engine"
mount -o remount,bind,ro,nosuid,nodev "$root/engine"
cp -- "$job/data/input.luau" "$root/work/input.luau"
for device in null zero urandom; do
  : > "$root/dev/$device"
  mount --bind "/dev/$device" "$root/dev/$device"
done
# Limits are inherited by the Python engine and every Luau/AST child. The bot
# also enforces an overall wall timeout and a bound on captured process output.
trap - EXIT
/usr/sbin/chroot "$root" /usr/bin/env -i HOME=/work TMPDIR=/work PATH=/usr/bin:/bin \
  LANG=C.UTF-8 PYTHONDONTWRITEBYTECODE=1 \
  /usr/bin/setpriv --bounding-set=-all --inh-caps=-all --ambient-caps=-all --no-new-privs \
  /usr/bin/prlimit --as=1610612736 --fsize=33554432 --nofile=128 --cpu=145 -- \
  /usr/bin/python3 /engine/deobf/deob.py /work/input.luau -o /work/result.luau \
  --obfuscator luraph_v15 --no-pypy --timeout 85 --budget 25 --arena-report \
  --arena-lift-budget 100 --arena-wall-budget "$wall" || {
    echo 'LPH_ERROR=ENGINE_FAILED' >&2; exit 2;
  }
[ -f "$root/work/result.luau" ] && [ ! -L "$root/work/result.luau" ]
if [ -x "$engine/deobf/bin/luau-compile" ] && /usr/sbin/chroot "$root" /usr/bin/env -i PATH=/usr/bin:/bin \
  /usr/bin/setpriv --bounding-set=-all --inh-caps=-all --ambient-caps=-all --no-new-privs \
  /usr/bin/prlimit --as=536870912 --fsize=1048576 --cpu=10 -- /engine/deobf/bin/luau-compile /work/result.luau >/dev/null 2>/dev/null; then
  echo 'LPH_V1:SYNTAX=valid'
else
  echo 'LPH_V1:SYNTAX=unverified'
fi
cp -- "$root/work/result.luau" "$job/data/result.luau"
