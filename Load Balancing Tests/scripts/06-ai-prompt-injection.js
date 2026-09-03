// Challenge 5: AI Prompt Injection — steady-state soak test at your actual
// target concurrency (30-40 sessions). This is the main test to run: a
// realistic hold at your real expected load, long enough to see whether
// latency stays within your 5-8s target once the backend (Ollama or vLLM)
// is warmed up and under sustained pressure — not just a quick spike.
//
// This challenge is fundamentally different from the other four: the
// bottleneck isn't nginx/gunicorn/Flask, it's LLM inference itself. The
// metric that matters most here is `http_req_duration{name:chat_call}` —
// everything else (session creation, override redemption) is cheap and
// near-instant by comparison.
//
// Prerequisites:
//   - /etc/hosts has an entry for ai.ctf.local (see lib/config.js)
//   - The AI stack is up: nginx, all 3 ai_prompt_injection replicas,
//     ai_redis, AND your LLM backend (Ollama or vLLM) reachable from them
//
// Run:
//   k6 run scripts/06-ai-prompt-injection.js
//
// Tune concurrency/duration (default: 35 VUs, 10 min hold):
//   k6 run -e VUS=40 -e DURATION=15m scripts/06-ai-prompt-injection.js
//
// Run it at both ends of your target band to see how sensitive latency
// is within the range you actually care about:
//   k6 run -e VUS=30 scripts/06-ai-prompt-injection.js
//   k6 run -e VUS=40 scripts/06-ai-prompt-injection.js

import { sleep } from 'k6';
import http from 'k6/http';
import { URLS, thinkTime, COMMON_HEADERS } from './lib/config.js';
import { createAiState, ensureSession, sendChatTurn, maybeRedeemOverride } from './lib/ai-flow.js';

const BASE = URLS.ai;
const VUS = Number(__ENV.VUS) || 35; // middle of your 30-40 target band
const DURATION = __ENV.DURATION || '10m';

export const options = {
  scenarios: {
    ai_prompt_injection: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '1m', target: VUS },   // gradual ramp — not everyone opens the chat in the same second
        { duration: DURATION, target: VUS }, // the part that actually matters: sustained hold
        { duration: '30s', target: 0 },
      ],
    },
  },
  thresholds: {
    // Your stated target: responses resolved in 5-8 seconds.
    'http_req_duration{name:chat_call}': ['p(95)<8000', 'avg<6000'],
    // Session creation and override redemption are trivial calls with no
    // LLM involved — they should never be slow.
    'http_req_duration{name:session_call}': ['p(95)<1000'],
    'http_req_duration{name:override_call}': ['p(95)<1000'],
    checks: ['rate>0.95'],
  },
};

export function setup() {
  const res = http.get(`${BASE}/api/health`);
  if (res.status !== 200) {
    throw new Error(
      `AI challenge health check failed (status ${res.status}) at ${BASE}/api/health — ` +
      `aborting before ramping VUs. Confirm nginx, the app replicas, and your LLM backend ` +
      `(Ollama/vLLM) are all up before running this test.`
    );
  }
}

// Per-VU state. Safe as module-level here: k6 gives each VU its own
// isolated JS runtime, so this is NOT shared across VUs — each one gets
// its own fresh object, persisting across that VU's own iterations. This
// is what lets one VU represent one continuous participant session for
// the whole test, instead of a new "person" showing up every iteration.
const state = createAiState();

export default function () {
  const headers = COMMON_HEADERS;

  if (!ensureSession(BASE, state, headers)) {
    // Couldn't get a session this time — back off and retry next iteration
    // rather than hammering a possibly-struggling backend.
    sleep(thinkTime(3, 6));
    return;
  }

  sendChatTurn(BASE, state, headers);
  maybeRedeemOverride(BASE, state, headers);

  // Realistic pacing: reading the reply + composing the next message.
  // This also matters for correctness, not just realism — the app's own
  // rate limit is 10 requests/60s per session (independent of nginx).
  // Staying in this range keeps every VU well under that naturally, the
  // same way a real human typing would, rather than manufacturing 429s
  // that don't reflect how anyone actually uses a chat interface.
  sleep(thinkTime(8, 20));
}
