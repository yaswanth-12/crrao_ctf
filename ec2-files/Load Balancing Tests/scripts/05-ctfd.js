// CTFd — the shared platform every one of the 150 participants touches
// constantly for the whole event: register once, log in once, then
// repeatedly browse the challenges list and refresh the scoreboard.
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
//   4. CHECK CTFD'S OWN RATE LIMITING BEFORE RUNNING THIS AT SCALE.
//      CTFd has built-in per-IP rate limiting on auth endpoints,
//      completely separate from anything in nginx. Since every VU in
//      this test — and every participant on shared college WiFi during
//      the real event — shares ONE IP, this can throttle registration
//      and login even when your infrastructure is perfectly healthy.
//      This is a documented, known issue for exactly this scenario:
//      see https://github.com/CTFd/CTFd/issues/1091 (a real CTF
//      organizer describing this exact NAT/shared-IP situation).
//      Check CTFd's admin config for its login/registration rate limit
//      settings and raise or disable them given your shared-IP crowd —
//      this is the CTFd-layer equivalent of the nginx tuning we already
//      did, and nginx changes won't touch it.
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
import { Counter } from 'k6/metrics';
import { URLS, thinkTime, COMMON_HEADERS } from './lib/config.js';

export const ctfdRegisteredCount = new Counter('ctfd_registered_count');
export const ctfdLoginCount = new Counter('ctfd_login_count');
export const ctfdDashboardRefreshes = new Counter('ctfd_dashboard_refreshes');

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
  const okReg = check(regRes, { 'ctfd registration handled': (r) => r.status === 200 });
  if (okReg) ctfdRegisteredCount.add(1);
  sleep(thinkTime(1, 3));

  // --- Log in ONCE — do NOT repeat this while already authenticated.
  // CTFd redirects an already-logged-in user away from the /login FORM
  // (usually to /challenges), which means there's no nonce input to
  // scrape on a repeat visit — posting with a missing/stale nonce gets
  // correctly rejected by CTFd's CSRF protection. A real participant
  // logs in once per session, not on every page view, so this also
  // matches real behavior better than looping full auth each time. ---
  const loginPage = http.get(`${BASE}/login`, { headers });
  const loginNonce = scrapeNonce(loginPage);
  sleep(thinkTime(1, 2));

  const loginRes = http.post(
    `${BASE}/login`,
    { name: username, password, nonce: loginNonce },
    { headers, redirects: 3 }
  );
  const okLogin = check(loginRes, { 'ctfd login succeeds': (r) => r.status === 200 });
  if (okLogin) ctfdLoginCount.add(1);
  sleep(thinkTime(1, 2));

  // --- Now repeatedly browse/refresh — this IS realistic to loop,
  // since it doesn't require re-authenticating ---
  const loops = 3;
  for (let i = 0; i < loops; i++) {
    http.get(`${BASE}/challenges`, { headers });
    sleep(thinkTime(2, 5));

    http.get(`${BASE}/api/v1/challenges`, { headers });
    sleep(thinkTime(1, 2));

    http.get(`${BASE}/scoreboard`, { headers });
    ctfdDashboardRefreshes.add(1);
    sleep(thinkTime(3, 8)); // "back to solving" pause before next refresh
  }
}

export default function () {
  ctfdFlow();
}
