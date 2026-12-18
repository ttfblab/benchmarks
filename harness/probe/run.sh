#!/bin/sh
# One probe run: execute k6, then emit the results JSON to stdout between
# markers so it can be recovered from machine logs verbatim.
set -u

RJSON=/tmp/result.json
rm -f "$RJSON"

# k6 exits non-zero when thresholds fail. That is a finding, not a crash:
# always emit the results file if it exists.
k6 run --env RESULTS_JSON="$RJSON" /probe/ttfb.js || true

echo "===BEGIN_RESULTS_JSON==="
if [ -f "$RJSON" ]; then
  cat "$RJSON"
else
  echo '{"error": "k6 produced no results file"}'
fi
echo "===END_RESULTS_JSON==="
