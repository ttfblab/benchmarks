# spike-0001 — provenance of the CPU-steal readings

The warm result's provenance note and commit e6d09ad cite "0% CPU steal at
22:34Z vs 92% under sustained load at 22:19Z" without naming the source.
This file records exactly what produced both numbers, recovered from the
measurement session's command history (2026-12-19). Append-only companion
to spike-0001-{cold,warm}.json; the result files themselves are unchanged.

## Source (both readings, identical method)

- **Counter:** the guest kernel's own steal accounting — the `st` field of
  `top`'s `%Cpu(s)` line, i.e. values derived from the target's `/proc/stat`
  (stolen time as reported by the guest OS). Not a hypervisor counter, not
  Fly's dashboard metrics, not anything read from the probe.
- **Command:** `flyctl ssh console -a ttfblab-target -C 'top -b -n 1 | grep Cpu'`
  — one `top` invocation, batch mode, single iteration, over SSH into the
  target machine (fly.io shared-cpu-1x 512MB, fra, machine 8edd417b1611d8).
- **Interval:** `top -b -n 1`'s first iteration reports CPU time accumulated
  **since boot**, not a point-in-time instantaneous sample. Both readings are
  therefore since-boot averages.

## Reading 1 — 92.2% st at 22:19:00Z

`top` header: "up 4 min, load average: 4.06". The machine had been under
sustained 5-VU crawl essentially since boot (baseline curls at ~22:14 show
the throttle already engaged), so **92.2 is the boot-to-22:19 average steal
under sustained load** — not an instantaneous snapshot. Directionally real
(4 minutes of crawl against a shared-cpu burst budget); statistically it is
an interval average whose interval happens to be almost entirely loaded.

## Reading 2 — 0.0% st at 22:34:05Z

`top` header: "up 13 min, load average: 0.03". The target was then idled
deliberately (~10 min wait for burst-credit recovery, plus settle). **0.0 is
the boot-to-22:34 average**, i.e. the earlier 4 loaded minutes diluted across
13 mostly-idle minutes by the since-boot averaging. The "0%" reflects
recovery, but the reading itself is again an interval average, not a sample.

## Consequences

1. The 0%→92% contrast is directionally sound — the guest steal counter
   emptied after idle and filled under sustained crawl — but neither number
   is an instantaneous measurement, and a reader assuming `top -b -n 1` reads
   "right now" would be misled.
2. spike-0001's TTFB numbers do not depend on these readings; they stand.
3. Future runs measure steal with an interval protocol instead: read
   `/proc/stat` twice with a known gap (or `vmstat 1 N`) and record machine,
   interval, and sample count alongside the value. Codified in methodology
   v1's CPU-steal section.
