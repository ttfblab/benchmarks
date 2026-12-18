# TTFB methodology v1

**Status: DRAFT.** This file is a skeleton for human review. It is not in force. A number on ttfblab.com depends on it only after a human edits this text, removes this status, and signs the commit that lands it. Until then, `schemas/ttfb-result/v1.schema.json` does not point here. The next schema bump is what adds that pointer; v1 result files do not name a methodology version.

Proposed identifier, for that bump: `ttfblab/methodology/ttfb@1`.

The measurement code this draft describes is `harness/k6/ttfb.js`. The first runs it describes are `results/2026-12-18/spike-0001-warm.json` and `results/2026-12-18/spike-0001-cold.json`, produced by harness commit `8acfa10644549b8a8ce4b953a50f332bd2859132`. Where this draft and that script disagree, the open points at the bottom say so. Do not publish past a disagreement by picking the convenient reading.

## Definitions

### TTFB

TTFB in this project is k6's `http_req_waiting`: the time the VU spends waiting for the remote host, from the moment the request has been sent until the first byte of the response arrives. The unit in result files is milliseconds, unrounded.

It does not include time blocked waiting for a connection slot, TCP connect, TLS handshake, or bytes received after the first. Those are other k6 metrics (`http_req_blocked`, `http_req_connecting`, `http_req_tls_handshaking`, `http_req_receiving`) and they are not in `ttfb_ms`. After the first request on a VU, k6 reuses the connection, so later samples are server wait on an already open connection. A browser figure that starts at DNS or at the TLS handshake is a different number, in either direction.

The published object is `ttfb_ms`. For a warm run it is the summary of the submetric `http_req_waiting{phase:measure}`. For a cold run the same submetric is the whole test, and `ttfb_ms` matches `ttfb_ms_all_phases`. `ttfb_ms_all_phases` is the unfiltered `http_req_waiting` summary, kept so a reader can see the exclusion instead of trusting it.

k6's default summary emits `avg`, `min`, `med`, `p(90)`, `p(95)`, and `max`. It does not emit `p(99)` unless the script asks. v1 does not ask. A null `p99` is the summary telling the truth. Do not fill it in.

The script also records a custom Trend named `ttfb_ms` from `res.timings.waiting`, and only when the check passes. The results file does not read that Trend. `res.timings.waiting` is the last hop only. Aggregating it will not reproduce `ttfb_ms`.

If the `phase:measure` submetric is missing from the summary, the script copies `ttfb_ms_all_phases` into `ttfb_ms`. On a warm run that fallback re-mixes warmup into the canonical number. A warm file whose two objects are identical is not evidence that exclusion worked. The spike warm file is the shape that is evidence: the objects differ (`p95` 485.7 ms canonical, 464.4 ms all-phases).

### Redirects

Redirects are followed, up to 5 (`redirects: 5` on the GET; k6's own default is 10). k6 emits a separate `http_req_waiting` sample for every hop, and those samples carry the request's tags, including `phase`. The canonical series therefore contains intermediate 3xx hops and the final response as separate observations.

That is not a 200-only series, and it is not the sum of the chain. A host that drops 3xx samples, or a host that adds the hops into one "time until the document starts," will publish a different percentile and a different request count. Fast redirects pull this percentile down and inflate `totals.requests`. Slow redirects show up as their own samples.

The script comment that says waiting time answers "how long until the page starts arriving" is looser than the metric. This section is the rule. The results file does not break out status codes, so a reader cannot count hops from the JSON. See open points.

The check in the script treats a final status in `[200, 400)` as success. That check gates the unused custom Trend and the `ttfb_failures` counter. It does not filter `http_req_waiting{phase:measure}`. Failed requests remain in the published distribution when k6 recorded a waiting sample for them. `totals.failed_ratio` is the overall `http_req_failed` rate, every phase, not the measure-phase rate the threshold uses.

Per-request timeout is 30 seconds. Response bodies are discarded (`discardResponseBodies: true`). Discarding the body does not remove waiting time. It does mean this number is not a download time and not a page-load time.

### Cold

`scenario` is `cold` when the warmup scenario is not registered. The measure scenario starts at `t = 0`: 5 VUs, 60 seconds, `gracefulStop` 2 seconds. There is no warmup phase to exclude. `ttfb_ms` and `ttfb_ms_all_phases` are the same series.

The operator procedure, which the script does not enforce: restart the target machine, then start the probe with `SCENARIO=cold` as soon as the machine accepts traffic, with no deliberate warmup and no idle soak. "Immediately" means no traffic inserted by us. It does not mean the restart syscall and the first sample share a timestamp. The gap is written in `runner.provenance_note`.

The canned `notes` string still says "target-side cache flush." The procedure here is a machine restart, which is what drops PHP and opcache state. The spike cold note records a restart and a launch about 90 seconds later. Until the script string changes, read `notes` as the script's boilerplate and `runner.provenance_note` as the run.

### Warm

`scenario` is `warm` when two scenarios run:

| Scenario | Executor | VUs | Duration | Starts | Exec | Tag |
| --- | --- | --- | --- | --- | --- | --- |
| `warmup` | `constant-vus` | 1 | 20s | `t = 0` | `warmup` | `phase=warmup` |
| `measure` | `constant-vus` | 5 | 60s | `t = 20s` | `measure` | `phase=measure` |

Both use `gracefulStop` of 2 seconds. Iterations already running at the end of a scenario get up to 2 seconds to finish, and those samples keep their tag. The measure window is 60 seconds of new iterations, plus up to 2 seconds of completions. It is not a hard clip at 60.000.

Exclusion is the tag plus the submetric. `warmup()` calls `hit('warmup')`. `measure()` calls `hit('measure')`. `handleSummary` reads `http_req_waiting{phase:measure}` into `ttfb_ms` and leaves every phase, warmup included, in `ttfb_ms_all_phases`. Samples are not deleted. The warmup half of the distribution stays in the file, on purpose, so the exclusion can be checked by subtraction rather than by trust.

Warmup's graceful stop overlaps the first two seconds of the measure scenario. One warmup VU can still be in flight while the five measure VUs start. Those requests stay out of `ttfb_ms` because of the tag. They are still load on the target. The overlap is real and small.

### Load profile

Five concurrent clients, 60 seconds, no think time. Nothing in `hit`, `warmup`, or `measure` sleeps. Each VU sends the next GET as soon as the previous one returns. The executor is `constant-vus`, a closed loop: concurrency is the input, and the request rate is an output that falls when responses slow down.

That is a sustained crawl of one URL. It is not a person loading a page. There is no browser, no asset waterfall, no cache-warming courtesy click, no pause. A single request against an idle machine will look better than this profile, on every host, and the gap widens on shared-CPU plans that give up burst credit under continuous load. The gap is the reason for the profile. An idle-window demo is not a rebuttal of a number taken under it.

`totals.requests` is k6's `http_reqs` count for the whole process: warmup, measure, and every redirect hop. Dividing it by 60 does not produce a measure-phase rate. v1 has no canonical req/s field.

## Rules

### Latency budget

The budget is p95 of `ttfb_ms` under 500 ms. The script encodes the same cut as the threshold `http_req_waiting{phase:measure}`: `p(95)<500`, and a second threshold `http_req_failed{phase:measure}`: `rate<0.01`.

Load capacity, as a term, means the request rate at which that p95 crosses 500 ms. This profile does not search for it. It holds five clients and reports the distribution. A pass at five clients is a screen. It is not a capacity result, and it must not be quoted as one.

A breached threshold is a finding. `harness/probe/run.sh` still prints the results JSON when k6 exits non-zero. The spike files record `"thresholds": {}` because the summary path did not fill the object. Pass or fail is computed from `ttfb_ms.p95` and from `totals.failed_ratio`, not from the empty object. The schema says this on purpose.

The spike warm run: canonical p95 485.7 ms, under the budget, max 5438 ms. The spike cold run: canonical p95 5151 ms, over the budget. Both stand. Neither was edited to pass.

### Probe placement

`probe.region` is a claim about where the clients ran. One region is one region's answer. A file from `iad` says nothing about `fra`, `lhr`, or a reader's laptop. Hosts are compared only across files whose probe region, probe provider, and probe size match, or the comparison states the mismatch in the same sentence as the number.

The path is part of the number. The spike probe is `iad` and the target is `fra`. That p95 includes the path between those regions plus server wait. A same-region probe measures a different thing.

`probe.size` is recorded because the probe can be the bottleneck. The spike probe is `shared-cpu-1x, 256MB`. A small shared probe under five tight loops can add its own delay, and a later reader cannot correct for a SKU that was never written down. `probe.machine_id` and `probe.image` pin the machine and the image that actually ran.

### Target configuration

The reference stack is stock WordPress plus the SQLite Database Integration drop-in, nothing tuned past what that image and the host's default SKU already do. The build is `harness/target-flywp/Dockerfile`: `wordpress:php8.3-apache`, the plugin zip taken from wordpress.org at build time, `db.php` installed from the plugin's `db.copy`, `wp-config.php` copied from the image's docker template. No object-cache plugin, no page cache, no extra PHP tuning.

Every host under this methodology gets that same stack, on the SKU a customer of that host would actually buy. We do not tune one host in a way that host would not hand a customer. If a platform cannot run this stack, the run is a different stack: `target.stack` says what ran, and the file is not compared as if it were this one.

`target.image` is the image reference the provider reported at run time. `target.stack` is where any drift from the Dockerfile is written. The spike's stack string records that `db.php` and the plugin were hand-copied onto a pre-existing volume once, and that later builds do the same copy inside the Dockerfile. That sentence stays. A setup fix required to boot stock SQLite is not a performance tuning, and it is not invisible either.

The Dockerfile does not pin the WordPress image or the plugin zip by digest. The spike's `target.image` is a fly deployment tag (`ttfblab-target:deployment-01MA5JT37KXSMRPYBJWAR31D7R`), not a content digest. See open points.

### Conduct

Every request sends `User-Agent: TTFBLab/0.1 (+https://github.com/ttfblab/benchmarks)`, set as k6's `userAgent` option.

Load runs against instances we operate, on accounts we control. Shared infrastructure is measured off-peak. v1 does not define a clock for off-peak; `generated_at` is the record of when the run happened, and the operator's judgment is not a secret substitute for that timestamp.

Where a host's terms forbid load testing, we do not run this profile and then apologize. We measure TTFB only, and the file says so. The harness has no third scenario for that yet. Until it does, "TTFB-only" is a refusal to run the five-VU crawl, not a number produced by `ttfb.js`. No AUP-limited host gets a v1 file that looks like a screen run.

## Disclosures

### Burst throttle on shared SKUs

Shared-CPU plans sell a baseline and a burst. This profile is exactly the shape that spends the burst: five clients, no pauses, a full minute. When the credit runs out, CPU steal rises and waiting time cliffs. That cliff is a property of the SKU under this load. It is reported next to the percentile. It is not a reason to delete the run, and it is not a reason to pretend the percentile was flat.

The observation goes in `runner.provenance_note`, with the figure and the time it was read. The spike warm note is the pattern: target idle about 12 minutes, CPU steal 0% at 22:34Z, against 92% under the sustained crawl at 22:19Z. Canonical p95 485.7 ms stayed inside the budget for most of the window. The max, 5438 ms, is the cliff coming back at the end of the same window. Both numbers are the result.

Cold does not wash that state off. Restarting a machine that is still partially throttled measures cold PHP and opcache on top of whatever credit is left. The spike cold note is the instance: probe launched about 90 seconds after restart, warm run only minutes earlier, p95 5151 ms. That p95 is cold bootstrap plus throttle. It is not a pure cold-cache figure, and the file does not call it one. A later cold run that wants the word "pure" needs a provenance note that records steal after the restart and before the probe, and a gap long enough that the note can say the credit had recovered. Silence is not that note.

This is the paragraph to hand someone who says the run caught them on a bad minute. The bad minute is the product, under a crawl we will run the same way next time. The note is how they check we did not hide which minute it was.

The spike does not say which command produced the steal percentages. That instrument is an open point. A note that gives a percentage and a timestamp still beats a note that gives neither.

### Corrections

Files under `results/` are not edited after they are committed. A wrong number, a wrong note, a wrong label: the fix is a new file. The old file stays, and git history stays.

An invalid run is not committed. The commit that drops it, or that changes the harness so the bad figure cannot be emitted again, says what was wrong and what the figure was. The instance is `8acfa10`. Warmup samples were in the primary aggregate: median 186 ms across all phases, against 5120 ms on the measure phase. That mixed figure was not committed as a result. The harness change moved `ttfb_ms` to the measure-phase submetric and kept the mix as `ttfb_ms_all_phases`. The first committed results (`e6d09ad`) are from that fixed script. There is no retracted JSON in the tree. The commit message is the record.

Threshold failure, an ugly percentile, and a throttle cliff are not invalid runs. Invalid means the procedure was not followed: wrong target, wrong scenario, missing provenance, a script that did not implement the exclusion, a probe that did not produce a summary. Taste is not a discard criterion.

### Provenance, checked in five minutes

A result file is usable only if a stranger can do the following against the public repo. Times below assume the repo is already cloned.

1. Read `harness.commit`. It is a 40-character hex SHA. Reject the file if it is not.
2. Confirm that commit is in the repo: `git cat-file -t <sha>` prints `commit`. If it is missing locally, `git fetch origin <sha>` and retry. Both ends of the chain are supposed to be public; a SHA that will not fetch fails the file.
3. Open the script that SHA actually ran: `git show <sha>:harness/k6/ttfb.js`. The scenario table in this document has to match that file. If the schema has started naming a methodology version, the file's version and this document's version match. v1 results do not carry that field yet.
4. Validate the JSON against the schema named in its `schema` field. From the repo root, `python3 harness/validate-results.py <path-to-file>`. The validator maps `ttfblab/ttfb-result@1` to `schemas/ttfb-result/v1.schema.json` and rejects unknown fields. It needs the `jsonschema` package. Exit 0 is the check.
5. Check the signature on that commit. The signature bytes are an SSH signature in the commit object (`git cat-file -p <sha>`, the `gpgsig` block). Harness and results commits are signed by the agent key. Methodology commits are signed by the human. `git verify-commit <sha>` is the check a reader should be able to run.

Step 5 is not finishable today. This clone has no `gpg.ssh.allowedSignersFile`, and the public keys are not in the repo, so `git log --show-signature` reports that it cannot verify. Seeing a `gpgsig` block proves a signature was attached. It does not prove which key, and it does not prove the key is ours. Until the allowed signers file and both public keys are published, say that, and do not write "signature verified."

## Limitations

Five VUs for 60 seconds, closed loop, no think time, is a screening instrument. It answers one question: under this crawl, from this probe, what does the `http_req_waiting` distribution look like, and did p95 stay under 500 ms? It does not answer how many requests per second the host can serve before the breach, how the host behaves with think time, or how a browser session feels.

Each file is one WordPress build, one stack, one probe region, one target region, one SKU pair. The spike is `wordpress:php8.3-apache` plus SQLite, probe `iad` / `shared-cpu-1x` 256 MB, target `fra` / `shared-cpu-1x` 512 MB. Those are versioned by `harness.commit`, `target.image`, `target.stack`, `probe.image`, and `probe.size`. They do not extend to MySQL, to another PHP line, to a cached front, or to another path on the earth.

The request is a single anonymous GET of the site root. No logged-in session, no admin, no asset requests. `http_req_waiting` excludes connection setup. Quoted alone, the percentile overstates how fast a fresh browser navigation feels, and the load profile understates how kind a single idle request feels. Quote them together, or do not quote them.

p99 is null in v1. `totals.requests` is not a measure-phase rate. `harness.k6_version` in the spike files is the placeholder `see raw k6 invocation; recorded by runner`. The probe image builds k6 `v0.54.0` (`harness/probe/Dockerfile`). The file does not record that version, so the Dockerfile pin is the evidence, not the field. Probe-side CPU steal was not written down next to the target's.

## Open points

Resolve these before dropping the draft status. Each one is a place this text would otherwise overclaim.

1. **Version id.** Confirm `ttfblab/methodology/ttfb@1`, or replace it, before the schema bump references it.
2. **Cold boilerplate.** `notes` in `ttfb.js` still says "cache flush." The procedure in this draft is a machine restart. Change the script, or change this draft, so a result file and the methodology use the same noun.
3. **Redirect proof.** Confirm with one traced run that hop samples inherit `phase=measure`. The accounting above assumes they do. The spike JSON cannot show it. Also decide whether the script comment ("until the page starts arriving") gets rewritten to match the per-hop metric.
4. **Image identity.** Decide whether `target.image` must be a content digest. The spike recorded a fly deployment tag. The Dockerfile floats `wordpress:php8.3-apache` and the plugin zip.
5. **k6 version field.** The runner should write the real version into `harness.k6_version`. Until it does, the limitation above has to stay.
6. **Steal instrument.** Name the command, the host it ran on, and the interval. The spike gives 0% and 92% without a source.
7. **Probe steal.** Decide whether a run also records probe-side steal. The spike does not.
8. **Signature check.** Publish the agent key, the human key, and an allowed signers file, and replace step 5 with a command that exits 0 for a stranger. Until then the five-minute claim is four minutes plus a gap.
9. **TTFB-only.** Define the reduced procedure (clients, duration, think time, how the file is labeled) and implement it, or keep the rule as a refusal and say so in fewer words.
10. **Off-peak.** Give it a clock, or state in the conduct section that v1's only record is `generated_at` plus operator judgment.
11. **Failure-rate threshold.** Confirm that measure-phase `http_req_failed` under 1% is part of the methodology, not an incidental k6 threshold. The published `failed_ratio` is the all-phase rate, which is a different number.
12. **Capacity.** This draft defines load capacity and then says v1 does not measure it. Delete the term until a sweep exists, or keep it and keep the warning. Do not let a later page quote the definition without the warning.
