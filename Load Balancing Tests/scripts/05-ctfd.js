// CTFd — the shared platform every one of the 150 participants touches
// constantly for the whole event: register once, then repeatedly log in,
// browse the challenges list, and refresh the scoreboard.
//
// PREREQUISITES:
//   1. CTFd's own /setup wizard must already be completed (event name,
//      admin account) — this script only exercises the PARTICIPANT side.
//   2. This script assumes CTFd is in "Users" mode. If your instance is
//      configured for "Teams" mode (matches your 40-teams-of-4 setup),
//      there's an additional team create/join step after registration
//      that isn't included here — tell me your CTFd user_mode setting
//      and I'll add it.
//   3. CTFd protects forms with a `nonce` CSRF token embedded as a hidden
//      input on each form page. We scrape it with res.html() before every
//      POST, exactly like a real browser submitting the rendered form.
//
// NOTE ON FLAG SUBMISSION: intentionally NOT included here. CTFd's flag
// submission is an authenticated API call whose CSRF handling differs
// across CTFd versions (meta tag vs. injected JS variable). Rather than
// ship a guess that might silently 403 in your test and give you false
// confidence, this script covers the traffic that dominates CTFd's real
// load anyway — login, challenge browsing, scoreboard polling — and skips
// the comparatively rare submit action. Happy to add it once you confirm
// your CTFd version's exact CSRF token source.
//
// Run standalone:  k6 run scripts/05-ctfd.js

import http from 'k6/http';
import { check, sleep } from 'k6';
import { URLS, thinkTime, COMMON_HEADERS } from './lib/config.js';

const BASE = URLS.ctfd;

const VUS = Number(__ENV.VUS) || 50;
const DURATION = __ENV.DURATION || '3m';

export const options = {
  scenarios: {
    ctfd: {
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

function scrapeNonce(res) {
  return res.html().find('input[name="nonce"]').first().attr('value');
}

export function ctfdFlow() {
  const headers = COMMON_HEADERS;
  const username = `player_${__VU}_${__ITER}_${Date.now()}`;
  const email = `${username}@loadtest.local`;
  const password = 'LoadTest!123';

  // --- Register once ---
  const regPage = http.get(`${BASE}/register`, { headers });
  const regNonce = scrapeNonce(regPage);
  sleep(thinkTime(2, 4));

  const regRes = http.post(
    `${BASE}/register`,
    { name: username, email, password, nonce: regNonce },
    { headers, redirects: 3 }
  );
  check(regRes, { 'ctfd registration handled': (r) => r.status === 200 });
  sleep(thinkTime(1, 3));

  // --- Then repeatedly: log in, browse challenges, check scoreboard ---
  // (Loop a few times per iteration to mimic a participant refreshing
  // the scoreboard / re-checking challenges over the course of the event,
  // without needing an extremely long-running VU.)
  const loops = 3;
  for (let i = 0; i < loops; i++) {
    const loginPage = http.get(`${BASE}/login`, { headers });
    const loginNonce = scrapeNonce(loginPage);
    sleep(thinkTime(1, 2));

    const loginRes = http.post(
      `${BASE}/login`,
      { name: username, password, nonce: loginNonce },
      { headers, redirects: 3 }
    );
    check(loginRes, { 'ctfd login succeeds': (r) => r.status === 200 });
    sleep(thinkTime(1, 2));

    http.get(`${BASE}/challenges`, { headers });
    sleep(thinkTime(2, 5));

    http.get(`${BASE}/api/v1/challenges`, { headers });
    sleep(thinkTime(1, 2));

    http.get(`${BASE}/scoreboard`, { headers });
    sleep(thinkTime(3, 8)); // "back to solving" pause before next refresh
  }
}

export default function () {
  ctfdFlow();
}
