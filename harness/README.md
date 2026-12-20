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
# 1. build the probe image (context = repo root via fly.probe.toml)
fly deploy -c fly.probe.toml --build-only --remote-only
#    capture the image's content digest — flyctl prints the registry ref
#    with @sha256:... at the end of the build/deploy output. Record it.

# 2. launch a measurement machine (region-pinned); use the @sha256: ref,
#    NOT the :deployment-<id> tag — tags are mutable pointers
fly machine run registry.fly.io/ttfblab-probe@sha256:<digest> \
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

**Image digests in results (schema v2 requirement).** `probe.image` and
`target.image` must be content-addressed (`…@sha256:<64 hex>`); deployment
labels identify an event, not the bytes that ran, and are rejected by the
schema. Sources for the digest, in order of preference:

1. `flyctl` deploy output (prints the pushed registry ref with `@sha256:`).
2. `fly machine status <id> --json` → `.config.image` for the machine that
   actually ran (if flyctl reports the tag there instead of the digest,
   resolve it against the registry: `fly auth docker`, then
   `docker buildx imagetools inspect registry.fly.io/<app>:<tag>` and use the
   `docker-content-digest` header value).
3. Target rebuilds only after a committed Dockerfile pin change — the base
   image and plugin are pinned by digest/`sha256` there; upgrades are a
   commit that changes the pin, and the rebuilt image gets a new digest in
   the next results file.

Cold runs: restart the target machine (`fly machine restart -a
ttfblab-target <id>`), then immediately launch the probe with `SCENARIO=cold`.
