// Challenge 5: AI Prompt Injection — STEPPED CONCURRENCY RAMP.
//
// Your own AI Prompt Injection README already calls this out as the plan
// ("Load test with increasing concurrent sessions (10 -> 150) and watch
// latency/error rate/GPU utilization before event day") — this script is
// that test, scoped to plateaus around your actual target: 10, 20, 30, 40.
//
// Where 06-ai-prompt-injection.js answers "is 35 concurrent OK?", this one
// answers "at what point does it STOP being OK?" — i.e. the shape of the
// latency curve as you approach and move through your target band, not
// just a single data point at it. That's the more useful question if
// you're still deciding between Ollama and vLLM, or sizing GPU headroom.
//
// READING THE RESULTS — k6's own end-of-run summary only gives ONE
// aggregate number for the whole test, which won't show you how latency
// changed stage-by-stage. Two practical ways to get the per-stage view:
//
//   1. Simplest — CSV output, no extra setup:
//        k6 run --out csv=ai_ramp_results.csv scripts/06b-ai-concurrency-ramp.js
//      Every request is timestamped in the CSV, so you can plot
//      chat_call duration against time and visually match it to the
//      10/20/30/40 stage boundaries (each stage is STEP_DURATION long,
//      default 2m, with 30s ramps between — see the stages below).
//
//   2. If you want it inside your EXISTING Grafana dashboard alongside
//      CPU/memory/GPU: k6 can push metrics to Prometheus via remote
//      write. Your prometheus.yml doesn't currently have
//      --web.enable-remote-write-receiver enabled, so this needs a
//      one-line compose.yml change first:
//        prometheus:
//          command: --config.file=/etc/prometheus/prometheus.yml --web.enable-remote-write-receiver
//          ports: ["9090:9090"]   # if not already exposed
//      Then run:
//        K6_PROMETHEUS_RW_SERVER_URL=http://localhost:9090/api/v1/write \
//        k6 run -o experimental-prometheus-rw scripts/06b-ai-concurrency-ramp.js
//      This is the nicer option (same dashboard as your existing CPU/
//      memory graphs) but optional — CSV is enough to answer the question.
//
// Run (defaults to 2 min per plateau, ~11 min total):
//   k6 run scripts/06b-ai-concurrency-ramp.js
//
// Longer holds per stage for more stable readings:
//   k6 run -e STEP_DURATION=5m scripts/06b-ai-concurrency-ramp.js

import { sleep } from 'k6';
import http from 'k6/http';
import { URLS, thinkTime, COMMON_HEADERS } from './lib/config.js';
import { createAiState, ensureSession, sendChatTurn, maybeRedeemOverride } from './lib/ai-flow.js';

const BASE = URLS.ai;
const STEP_DURATION = __ENV.STEP_DURATION || '2m';
const RAMP = '30s';

export const options = {
  scenarios: {
    ai_concurrency_ramp: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: RAMP, target: 10 },
        { duration: STEP_DURATION, target: 10 },
        { duration: RAMP, target: 20 },
        { duration: STEP_DURATION, target: 20 },
        { duration: RAMP, target: 30 },
        { duration: STEP_DURATION, target: 30 },
        { duration: RAMP, target: 40 },
        { duration: STEP_DURATION, target: 40 }, // your actual target ceiling
        { duration: RAMP, target: 0 },
      ],
    },
  },
  thresholds: {
    // Applied over the WHOLE run (including the lighter early stages), so
    // this threshold alone won't tell you exactly which stage degraded —
    // that's what the CSV/Prometheus data is for. This just catches a
    // clearly broken run early.
    'http_req_duration{name:chat_call}': ['p(95)<10000'],
  },
};

export function setup() {
  const res = http.get(`${BASE}/api/health`);
  if (res.status !== 200) {
    throw new Error(
      `AI challenge health check failed (status ${res.status}) at ${BASE}/api/health — ` +
      `aborting before ramping VUs.`
    );
  }
}

const state = createAiState();

export default function () {
  const headers = COMMON_HEADERS;

  if (!ensureSession(BASE, state, headers)) {
    sleep(thinkTime(3, 6));
    return;
  }

  sendChatTurn(BASE, state, headers);
  maybeRedeemOverride(BASE, state, headers);

  sleep(thinkTime(8, 20));
}
