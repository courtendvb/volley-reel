#!/bin/sh
# Fresh settings folder and a fresh copy of the demo project each time, then record.
# Usage: sh run-record.sh <workDir> <projectToCopy>
set -e
W="$1"; P="$2"
rm -rf "$W/userdata" "$W/project"; mkdir -p "$W"; cp -r "$P" "$W/project"
DEMO_USERDATA="$W/userdata" DEMO_PROJECT="$W/project" node "$(dirname "$0")/record.mjs" "$W"
