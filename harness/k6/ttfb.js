// TTFBLab TTFB probe — the spike script.
//
// Measures time-to-first-byte (http_req_waiting) against a single URL from a
// single probe. Warm runs prime the target first; priming requests are tagged
// phase=warmup and excluded from the reported aggregates.
//
// Honesty rules baked in:
//  - identifying User-Agent on every request;
//  - fixed latency budget: the p95 TTFB threshold is 500ms, matching the
//    published methodology (load capacity is "req/s before p95 TTFB > 500ms");
//  - no retries, no request coalescing tricks: what you see is what came off
//    the wire.
//
// Config is entirely via environment variables; see README.md.

import http from 'k6/http';
import { check } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const TARGET_URL = __ENV.TARGET_URL;
const HOST_LABEL = __ENV.HOST_LABEL || 'unlabelled';
const SCENARIO = __ENV.SCENARIO || 'warm';
const PROBE_ID = __ENV.PROBE_ID || 'unknown-probe';
const PROBE_REGION = __ENV.PROBE_REGION || 'unknown-region';
const PROBE_PROVIDER = __ENV.PROBE_PROVIDER || 'unknown-provider';
const HARNESS_COMMIT = __ENV.HARNESS_COMMIT || 'unknown-commit';

if (!TARGET_URL) {
  throw new Error('TARGET_URL is required');
}

export const options = {
  scenarios: Object.assign(
    SCENARIO === 'warm'
      ? {
          warmup: {
            executor: 'constant-vus',
            vus: 1,
            duration: '20s',
            exec: 'warmup',
            gracefulStop: '2s',
          },
        }
      : {},
    {
      measure: {
        executor: 'constant-vus',
        vus: 5,
        duration: '60s',
        exec: 'measure',
        startTime: SCENARIO === 'warm' ? '20s' : '0s',
        gracefulStop: '2s',
      },
    }
  ),
  thresholds: {
    'http_req_waiting{phase:measure}': ['p(95)<500'],
    'http_req_failed{phase:measure}': ['rate<0.01'],
  },
  // k6's built-in batching/redirect behaviour is fine; we only forbid hiding
  // failures. Redirects are followed and counted in waiting time, which is
  // the honest answer to "how long until the page starts arriving".
  discardResponseBodies: true,
  userAgent: 'TTFBLab/0.1 (+https://github.com/ttfblab/benchmarks)',
};

const measuredTTFB = new Trend('ttfb_ms', true);
const measuredFailures = new Counter('ttfb_failures');

function hit(phase) {
  const res = http.get(TARGET_URL, {
    tags: { phase, host: HOST_LABEL },
    redirects: 5,
    timeout: '30s',
  });
  const ok = check(res, {
    'status is 2xx/3xx': (r) => r.status >= 200 && r.status < 400,
  });
  if (phase === 'measure') {
    if (ok) {
        measuredTTFB.add(res.timings.waiting, { phase: 'measure' });
    } else {
        measuredFailures.add(1, { phase: 'measure' });
    }
  }
  return res;
}

export function warmup() {
  hit('warmup');
}

export function measure() {
  hit('measure');
}

export function handleSummary(data) {
  const w = data.metrics.http_req_waiting;
  const sub = w && w.values ? w.values : {};
  const failed = data.metrics.http_req_failed;
  const reqs = data.metrics.http_reqs;

  const result = {
    schema: 'ttfblab/ttfb-result@1',
    generated_at: new Date().toISOString(),
    host: HOST_LABEL,
    target_url: TARGET_URL,
    scenario: SCENARIO,
    probe: {
      id: PROBE_ID,
      region: PROBE_REGION,
      provider: PROBE_PROVIDER,
    },
    harness: {
      commit: HARNESS_COMMIT,
      k6_version: 'see raw k6 invocation; recorded by runner',
    },
    thresholds: data.thresholds || {},
    totals: {
      requests: reqs && reqs.values ? reqs.values.count : null,
      failed_ratio: failed && failed.values ? failed.values.rate : null,
    },
    // Populated below: measured-phase values are the canonical numbers for
    // warm runs; the overall metric (which mixes in warmup requests) is kept
    // alongside for audit.
    ttfb_ms: null,
    ttfb_ms_all_phases: {
      avg: sub.avg ?? null,
      min: sub.min ?? null,
      med: sub.med ?? null,
      p90: sub['p(90)'] ?? null,
      p95: sub['p(95)'] ?? null,
      p99: sub['p(99)'] ?? null,
      max: sub.max ?? null,
    },
    notes:
      SCENARIO === 'cold'
        ? 'Cold run: no warmup phase; run immediately after a full target-machine restart (clears OS page cache, OPcache, and any on-box object cache; does not touch off-box caches).'
        : 'Warm run: 20s 1-VU warmup (tagged phase=warmup) excluded from ttfb_ms; aggregates cover the 60s measurement window only.',
  };

  const measureKey = 'http_req_waiting{phase:measure}';
  const msr = data.metrics[measureKey] && data.metrics[measureKey].values;
  result.ttfb_ms = msr
    ? {
        avg: msr.avg ?? null,
        min: msr.min ?? null,
        med: msr.med ?? null,
        p90: msr['p(90)'] ?? null,
        p95: msr['p(95)'] ?? null,
        p99: msr['p(99)'] ?? null,
        max: msr.max ?? null,
      }
    : result.ttfb_ms_all_phases; // cold runs have no warmup; overall is measured

  const out = {};
  if (__ENV.RESULTS_JSON) {
    out[__ENV.RESULTS_JSON] = JSON.stringify(result, null, 2) + '\n';
  }
  out['stdout'] = JSON.stringify(result.ttfb_ms, null, 2) + '\n';
  return out;
}
