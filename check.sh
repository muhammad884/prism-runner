#!/usr/bin/env sh
for f in *.js; do
  if ! node --check "$f"; then echo "FAILED: $f"; exit 1; fi
done
echo "OK: all JS files passed"
