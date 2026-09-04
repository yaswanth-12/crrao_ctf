// Challenge 1: Broken Vault (Cryptography, 4 stages)
//
// Real solve path: load page -> start -> submit stage 1..4 -> flag.
// Each stage in reality takes real participants a couple of minutes to
// solve (RSA, AES, symbol substitution, XOR) — we compress that to a few
// seconds of "think time" so the test finishes in a reasonable window
// while still spacing requests out like a human, not a script.
//
// We also model that most people get a stage wrong once before getting it
// right (real CTF behavior), and occasionally hit /api/reset (a misclick,
// or someone starting over) — both add realistic extra request volume
// beyond the pure "happy path."
//
// Run standalone:  k6 run scripts/01-broken-vault.js
// Tune VUs/time:   k6 run -e VUS=40 -e DURATION=5m scripts/01-broken-vault.js

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';
import { URLS, thinkTime, COMMON_HEADERS } from './lib/config.js';

export const vaultSolvedCount = new Counter('vault_solved_count');
export const vaultStageSubmits = new Counter('vault_stage_submits');

const BASE = URLS.vault;

// Correct answers, pulled directly from the app's ANSWERS dict (app.py).
const ANSWERS = {
  1: 'FLAG{7h3_br0k3n_',
  2: 'v4ul7_w4s_n3v3r_',
  3: '45_53cur3_45_7h3',
  4: '_k33p3r_7h0ugh7}',
};

const VUS = Number(__ENV.VUS) || 30;
const DURATION = __ENV.DURATION || '3m';

export const options = {
  scenarios: {
    broken_vault: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: VUS },
        { duration: DURATION, target: VUS },
        { duration: '30s', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.02'],
    http_req_duration: ['p(95)<2000'],
  },
};

function submitStage(headers, stage, answer) {
  const res = http.post(
    `${BASE}/api/submit`,
    JSON.stringify({ answer }),
    { headers: { ...headers, 'Content-Type': 'application/json' } }
  );
  vaultStageSubmits.add(1);
  const ok = check(res, {
    [`stage ${stage} submit got 200`]: (r) => r.status === 200,
  });
  
  if (ok && stage === 4 && answer === ANSWERS[4]) {
    vaultSolvedCount.add(1);
  }
  return res;
}

export function vaultFlow() {
  const headers = COMMON_HEADERS;

  // Fresh "participant" each iteration: reset server-side session state.
  http.post(`${BASE}/api/reset`, null, { headers });

  const landing = http.get(`${BASE}/`, { headers });
  check(landing, { 'landing page loads': (r) => r.status === 200 });
  sleep(thinkTime(1, 3));

  const start = http.post(`${BASE}/api/start`, null, { headers });
  check(start, { 'start returns 200': (r) => r.status === 200 });
  sleep(thinkTime(2, 5));

  for (let stage = 1; stage <= 4; stage++) {
    // ~30% chance of a wrong guess before the right one — realistic noise.
    if (Math.random() < 0.3) {
      submitStage(headers, stage, 'definitely_wrong_guess');
      sleep(thinkTime(1, 3));
    }
    submitStage(headers, stage, ANSWERS[stage]);
    sleep(thinkTime(2, 6)); // "reading the next stage" time
  }

  // Small chance of a stray reset click after finishing, like a real user.
  if (Math.random() < 0.05) {
    http.post(`${BASE}/api/reset`, null, { headers });
  }

  sleep(thinkTime(1, 2));
}

export default function () {
  vaultFlow();
}
