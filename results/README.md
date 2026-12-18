# Append-only evidence.

Files under `results/<YYYY-MM-DD>/` are committed by the measurement
pipeline and never edited afterwards. A correction is a new file; the old
one stays, git history included.

Every results file embeds `harness.commit` — the SHA of the harness code
that produced it.

## Naming

`<type>-<seqNNNN>-<host>-<probe-region>-<scenario>.json`, e.g.
`run-0002-flyio-iad-warm.json`. `spike-*` is reserved: it names the
one-off launch-validation runs from 2026-12-18 and is never reused.

## Schema

TTFB results validate against `schemas/ttfb-result/v1.schema.json`
(`ttfblab/ttfb-result@1`). The schema version in a file's `schema` field
names the schema it validates against, forever.
