// Challenge 3: Forgotten Door — NORMAL BROWSING traffic.
//
// This models the participants who are just looking around the site
// through a browser (checking /login, occasionally hitting a static
// asset) BEFORE or WITHOUT running a directory scanner. Pair this with
// 03b-forgotten-door-scan-burst.js (the actual enumeration traffic) to
// get the realistic full picture — most participants do a bit of both
// over the course of solving this challenge.
//
// NOTE: this challenge has NO "/" landing page — confirmed in the
// challenge's own README ("participants are handed the /login URL
// directly... discovery is finding the credentials, not the login
// page"). So this script starts at /login too, matching how a real
// participant actually experiences it, rather than assuming a home
// page that doesn't exist.
//
// Run standalone:  k6 run scripts/03a-forgotten-door-normal.js

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';
import { URLS, thinkTime, COMMON_HEADERS } from './lib/config.js';

export const doorNormalLoginVisits = new Counter('door_normal_login_visits');

const BASE = URLS.door;

const VUS = Number(__ENV.VUS) || 15;
const DURATION = __ENV.DURATION || '3m';

export const options = {
  scenarios: {
    forgotten_door_normal: {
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
    http_req_failed: ['rate<0.05'], // more tolerant: 404s here are expected/valid
    http_req_duration: ['p(95)<1500'],
  },
};

export function doorNormalFlow() {
  const headers = COMMON_HEADERS;

  // Real participants land directly on /login (no landing page exists).
  const loginPage = http.get(`${BASE}/login`, { headers });
  const ok = check(loginPage, { 'login page loads': (r) => r.status === 200 });
  if (ok) doorNormalLoginVisits.add(1);
  sleep(thinkTime(2, 5));

  // A static asset load, like a real browser rendering the page.
  http.get(`${BASE}/static/css/style.css`, { headers });
  sleep(thinkTime(3, 8)); // longer pause — "thinking about where else to look"
}

export default function () {
  doorNormalFlow();
}
