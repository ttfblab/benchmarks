# TTFBLab — benchmarks evidence monorepo

Independent infrastructure benchmarks, published with public provenance.
Every number on ttfblab.com is derived from data committed here.

## Layout

- `harness/` — the measurement code (k6 scripts, runners). Commodity tooling;
  the moat is the history, not the code.
- `schemas/` — versioned JSON Schemas for results files. A file's `schema`
  field names the schema it validates against, forever.
- `methodology/` — versioned, human-authored methodology documents. Machines
  do not write these; edits land by human PR.
- `results/<YYYY-MM-DD>/` — append-only JSON results committed by CI or the
  measurement agent. Files here are never edited after the fact: a correction
  is a new file, and the old one stays.

## Provenance rules

1. Every results file embeds the harness commit SHA that produced it. Both
   ends of the chain are publicly fetchable.
2. Commits are SSH-signed. Harness/results commits are signed by the agent
   key (authorship class: machine-measured); methodology commits are signed
   by the human.
3. Load tests run ONLY against instances we own, with an identifying
   user-agent, off-peak wherever the target is shared infrastructure. Where a
   host's terms prohibit load testing, we measure TTFB only and say so.

## Running the TTFB probe

```sh
k6 run \
  --env TARGET_URL=https://example.com/ \
  --env HOST_LABEL=myhost-plan-x \
  --env SCENARIO=warm \
  --env PROBE_ID=probe-us-east-1 \
  --env PROBE_REGION=us-east \
  --env PROBE_PROVIDER=digitalocean \
  --env HARNESS_COMMIT=$(git rev-parse HEAD) \
  --env RESULTS_JSON=out.json \
  harness/k6/ttfb.js
```

`SCENARIO=cold` skips the warmup phase (run immediately after a full restart
of the target machine — see harness/README.md for the exact sequence and what
a restart does and does not clear). Raw output is the handler's JSON;
canonical results files are assembled from it under `results/<date>/`.
