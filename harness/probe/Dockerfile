# TTFBLab probe image: k6 + the TTFB script, nothing else.
FROM alpine:3.20

ARG K6_VERSION=v0.54.0
RUN apk add --no-cache curl ca-certificates \
 && curl -fsSL "https://github.com/grafana/k6/releases/download/${K6_VERSION}/k6-${K6_VERSION}-linux-amd64.tar.gz" \
    | tar xz -C /usr/local/bin --strip-components=1 "k6-${K6_VERSION}-linux-amd64/k6" \
 && k6 version

# NOTE: build context is the REPO ROOT (single source of truth for ttfb.js
# is harness/k6/). Build with:
#   fly deploy --dockerfile harness/probe/Dockerfile --build-only
COPY harness/k6/ttfb.js /probe/ttfb.js
COPY harness/probe/run.sh /probe/run.sh
RUN chmod +x /probe/run.sh

# Machines are created per-run with env: TARGET_URL, HOST_LABEL, SCENARIO,
# PROBE_ID/REGION/PROVIDER, HARNESS_COMMIT, and provenance digests.
ENTRYPOINT ["/probe/run.sh"]
