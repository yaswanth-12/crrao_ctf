// Challenge 3: Forgotten Door — NORMAL BROWSING traffic.
//
// This models the participants who are just looking around the site
// through a browser (checking / , poking at /login, occasionally hitting
// a static asset) BEFORE or WITHOUT running a directory scanner. Pair
// this with 03b-forgotten-door-scan-burst.js (the actual enumeration
// traffic) to get the realistic full picture — most participants do a
// bit of both over the course of solving this challenge.
//
// Run standalone:  k6 run scripts/03a-forgotten-door-normal.js

import http from 'k6/http';
import { check, sleep } from 'k6';
import { URLS, thinkTime, COMMON_HEADERS } from './lib/config.js';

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

  const home = http.get(`${BASE}/`, { headers });
  check(home, { 'home page loads': (r) => r.status === 200 });
  sleep(thinkTime(2, 5));

  // Looks at the login page without necessarily having creds yet.
  const loginPage = http.get(`${BASE}/login`, { headers });
  check(loginPage, { 'login page loads': (r) => r.status === 200 });
  sleep(thinkTime(2, 4));

  // A static asset load, like a real browser rendering the page.
  http.get(`${BASE}/static/css/style.css`, { headers });
  sleep(thinkTime(3, 8)); // longer pause — "thinking about where else to look"
}

export default function () {
  doorNormalFlow();
}
