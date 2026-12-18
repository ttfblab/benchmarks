# Append-only evidence.

Files under `results/<YYYY-MM-DD>/` are committed by the measurement
pipeline and never edited afterwards. A correction is a new file; the old
one stays, git history included.

Every results file embeds `harness.commit` — the SHA of the harness code
that produced it.
