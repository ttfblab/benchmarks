# Probe + target on fly.io

The probe fleet runs as ephemeral fly Machines: boot, run k6, emit the
results JSON to stdout (recovered from machine logs), stop. Billing is
per-second; a stopped machine costs only its rootfs.

- **Probe** (`harness/probe/`): image contains k6 and the TTFB script.
  Machines are launched per-run with the full provenance env. App:
  `ttfblab-probe`. One machine per probe region.
- **Target** (`harness/target-flywp/`): stock WordPress + SQLite drop-in on a
  volume, app `ttfblab-target` in `fra`. First host under benchmark: fly.io
  itself, honestly labelled.

A run (from the repo root, flyctl authenticated):

```sh
# 1. build/probe image (context is the repo root — ttfb.js has ONE home)
fly deploy -a ttfblab-probe --dockerfile harness/probe/Dockerfile \
  --build-only --remote-only

# 2. launch a measurement machine (region-pinned)
fly machine run registry.fly.io/ttfblab-probe:deployment-<id> \
  -a ttfblab-probe --region iad --rm \
  --env TARGET_URL=https://ttfblab-target.fly.dev/ \
  --env HOST_LABEL=flyio-shared-cpu-1x-fra \
  --env SCENARIO=warm \
  --env PROBE_ID=probe-iad --env PROBE_REGION=iad \
  --env PROBE_PROVIDER=flyio \
  --env HARNESS_COMMIT=$(git rev-parse HEAD)

# 3. collect results JSON from machine logs, commit under results/<date>/
fly logs -a ttfblab-probe --no-tail
```

Cold runs: restart the target machine (`fly machine restart -a
ttfblab-target <id>`), then immediately launch the probe with `SCENARIO=cold`.
