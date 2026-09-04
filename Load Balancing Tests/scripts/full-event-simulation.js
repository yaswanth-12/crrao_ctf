// FULL EVENT SIMULATION — all challenges running concurrently, VU counts
// allocated to reflect your real numbers: 150 participants show up, spread
// across 4 web challenges (AI excluded per your request) + everyone also
// hitting CTFd throughout.
//
//   Broken Vault ........ 25 VUs
//   Wrong Student ....... 25 VUs
//   Forgotten Door ...... 25 VUs total -> 5 normal browsing + 20 running scans
//   Cookie Man .......... 25 VUs
//   AI Prompt Injection . 45 VUs
//   CTFd (shared, everyone touches it) ... 50 VUs
//   --------------------------------------------------
//   Total ............... 195 concurrent "participants"
//
// All scenarios ramp up together, hold at peak together, and ramp down
// together — this is what actually stress-tests nginx the way a real
// event opening (everyone arrives around the same time) would, rather
// than testing each challenge in isolation.
//
// Run:
//   k6 run scripts/full-event-simulation.js
//
// Tune the timeline (defaults: 2m ramp-up, 15m hold, 2m ramp-down):
//   k6 run -e RAMP_UP=1m -e HOLD=10m -e RAMP_DOWN=1m scripts/full-event-simulation.js
//
// While this runs, in another terminal:
//   docker stats
//   tail -f <path-to-nginx-access-log>   # watch for 429 / 503 status codes

export { vaultFlow } from './01-broken-vault.js';
export { studentFlow } from './02-wrong-student.js';
export { doorNormalFlow } from './03a-forgotten-door-normal.js';
export { doorScanFlow } from './03b-forgotten-door-scan-burst.js';
export { cookieFlow } from './04-cookie-man.js';
export { ctfdFlow } from './05-ctfd.js';
export { aiPromptFlow, setup } from './06-ai-prompt-injection.js';

const RAMP_UP = __ENV.RAMP_UP || '2m';
const HOLD = __ENV.HOLD || '15m';
const RAMP_DOWN = __ENV.RAMP_DOWN || '2m';

function stages(target) {
  return [
    { duration: RAMP_UP, target },
    { duration: HOLD, target },
    { duration: RAMP_DOWN, target: 0 },
  ];
}

export const options = {
  scenarios: {
    broken_vault: {
      executor: 'ramping-vus',
      exec: 'vaultFlow',
      startVUs: 0,
      stages: stages(25),
    },
    wrong_student: {
      executor: 'ramping-vus',
      exec: 'studentFlow',
      startVUs: 0,
      stages: stages(25),
    },
    forgotten_door_normal: {
      executor: 'ramping-vus',
      exec: 'doorNormalFlow',
      startVUs: 0,
      stages: stages(5),
    },
    forgotten_door_scan: {
      executor: 'ramping-vus',
      exec: 'doorScanFlow',
      startVUs: 0,
      stages: stages(20),
    },
    cookie_man: {
      executor: 'ramping-vus',
      exec: 'cookieFlow',
      startVUs: 0,
      stages: stages(25),
    },
    ctfd_platform: {
      executor: 'ramping-vus',
      exec: 'ctfdFlow',
      startVUs: 0,
      stages: stages(20),
    },
    ai_prompt_injection: {
      executor: 'ramping-vus',
      exec: 'aiPromptFlow',
      startVUs: 0,
      stages: stages(45),
    },
  },
  thresholds: {
    // Aggregate guardrails across the whole run. Per-challenge thresholds
    // live in each individual script when run standalone; here we mainly
    // want to know if the OVERALL error rate spikes during the peak hold.
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<3000'],
  },
};
