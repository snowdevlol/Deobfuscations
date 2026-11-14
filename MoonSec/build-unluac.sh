#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
SOURCE="$ROOT/deps/unluac/source/src"
BUILD="$ROOT/deps/unluac/build"
mkdir -p "$BUILD/classes"
javac -encoding UTF-8 --release 8 -sourcepath "$SOURCE" -d "$BUILD/classes" "$SOURCE/unluac/Main.java"
jar --create --file "$BUILD/unluac.jar" --main-class unluac.Main -C "$BUILD/classes" .
printf 'Built %s\n' "$BUILD/unluac.jar"
