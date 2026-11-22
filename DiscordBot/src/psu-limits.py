#!/usr/bin/env python3
"""Resource limits for PSU and descendants, not a filesystem/network sandbox."""
import os
import resource
import sys

if len(sys.argv) < 3:
    sys.exit(2)
for kind, value in ((resource.RLIMIT_CPU, 120), (resource.RLIMIT_FSIZE, 16 * 1024 * 1024),
                    (resource.RLIMIT_NOFILE, 128), (resource.RLIMIT_CORE, 0)):
    hard = resource.getrlimit(kind)[1]
    value = value if hard == resource.RLIM_INFINITY else min(value, hard)
    resource.setrlimit(kind, (value, value))
os.execv(sys.argv[1], sys.argv[1:])
