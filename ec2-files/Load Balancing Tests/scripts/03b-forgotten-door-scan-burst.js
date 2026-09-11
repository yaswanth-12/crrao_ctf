// Challenge 3: Forgotten Door — ENUMERATION BURST traffic.
//
// This is the important one for validating your nginx limits. It models
// participants running gobuster/ffuf/dirb-style wordlist scans: rapid
// sequential requests with near-zero think time, mimicking what a
// 10-40-thread scanner produces from a single machine.
//
// WORTH KNOWING while you read results: your nginx config's catch-all
// `location / { return 404; }` in the door.ctf.crraoaimscs.ac.in server block means
// any path that ISN'T /, /login, /notes, or /static/* is answered by
// NGINX ITSELF — it never reaches the Flask backend at all. That's good
// design (the backend is structurally protected from scan floods), but
// it also means this burst script is mostly stress-testing nginx's own
// request-handling and your forgotten_door limit_req zone's capacity —
// not backend load. Watch nginx's CPU via `docker stats`, and watch your
// access log for 429s (rate-limited) or 503s (connection-level failure)
// to see whether the zone's rate=500r/s burst=1000 setting holds up.
//
// Each VU here represents one "scanning participant" and internally fires
// a burst of many requests per iteration — so you don't need huge VU
// counts to generate realistic scanner-level request rates; that's how
// real multi-threaded scanners behave too.
//
// Run standalone:  k6 run scripts/03b-forgotten-door-scan-burst.js
// Push harder:     k6 run -e VUS=25 -e REQS_PER_BURST=100 scripts/03b-forgotten-door-scan-burst.js

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';
import { URLS, thinkTime, randInt, COMMON_HEADERS } from './lib/config.js';

export const doorScanBursts = new Counter('door_scan_bursts');
export const doorScanNotesFound = new Counter('door_scan_notes_found');
export const doorLoginWithCreds = new Counter('door_login_with_creds');

const BASE = URLS.door;

const VUS = Number(__ENV.VUS) || 10;
const DURATION = __ENV.DURATION || '2m';
const REQS_PER_BURST = Number(__ENV.REQS_PER_BURST) || 60; // ~ a small wordlist chunk

export const options = {
  scenarios: {
    forgotten_door_scan: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '20s', target: VUS },
        { duration: DURATION, target: VUS },
        { duration: '20s', target: 0 },
      ],
    },
  },
  thresholds: {
    // We EXPECT lots of 404s (that's the challenge). We're watching for
    // 429 (rate limited) / 503 (connection refused/queue overflow) rates
    // instead — see the custom checks below and your access log.
    http_req_duration: ['p(95)<1000'],
  },
};

// A representative slice of what a small directory wordlist looks like —
// mostly guesses that don't exist (and get a fast, cheap nginx-level 404),
// a few that plausibly could ("admin", "backup", "config" etc are classic
// wordlist entries), plus the real hidden path mixed in so it gets found
// like it would in a genuine scan.
const WORDLIST = [
  'admin', 'administrator', 'backup', 'config', 'config.php', '.env',
  'api', 'api/v1', 'test', 'staging', 'dev', 'old', 'tmp', 'private',
  'secret', 'secrets', 'hidden', 'internal', 'debug', 'console',
  '.git', '.git/config', 'wp-admin', 'wp-login.php', 'phpmyadmin',
  'server-status', 'robots.txt', 'sitemap.xml', '.well-known',
  'uploads', 'files', 'download', 'downloads', 'export', 'import',
  'db', 'database', 'sql', 'backup.sql', 'dump.sql', 'users',
  'user', 'accounts', 'account', 'settings', 'setup', 'install',
  'health', 'status', 'metrics', 'actuator', 'swagger', 'docs',
  'notes', // the real one — mixed in naturally, not guaranteed-first
];

export function doorScanFlow() {
  const headers = COMMON_HEADERS;

  // --- The burst: rapid-fire path guesses, minimal delay between them ---
  doorScanBursts.add(1);
  let foundNotes = false;
  for (let i = 0; i < REQS_PER_BURST; i++) {
    const path = WORDLIST[randInt(0, WORDLIST.length - 1)];
    const res = http.get(`${BASE}/${path}`, { headers });
    if (path === 'notes' && res.status === 200) {
      if (!foundNotes) doorScanNotesFound.add(1);
      foundNotes = true;
    }
    check(res, {
      'scan request handled (not a hard connection failure)': (r) => r.status !== 0,
    });
    // 10-60ms between requests ~= a scanner running several threads,
    // not zero delay (which would be unrealistic even for automated tools).
    sleep(thinkTime(0.01, 0.06));
  }

  // --- If not found during the random burst, fetch it directly (a real
  // scan run would surface it eventually via the wordlist) ---
  if (!foundNotes) {
    const notesRes = http.get(`${BASE}/notes`, { headers });
    check(notesRes, { 'notes page reachable': (r) => r.status === 200 });
  }
  sleep(thinkTime(1, 3)); // "reading the notes" pause

  // --- Follow through: use the discovered creds like a real participant ---
  http.get(`${BASE}/login`, { headers });
  sleep(thinkTime(1, 2));

  const loginRes = http.post(
    `${BASE}/login`,
    { username: 'newhire', password: 'Welcome2026!' },
    { headers, redirects: 3 }
  );
  const okLogin = check(loginRes, { 'login with discovered creds succeeds': (r) => r.status === 200 });
  if (okLogin) doorLoginWithCreds.add(1);
  sleep(thinkTime(1, 2));

  sleep(thinkTime(2, 5)); // gap before this "scanner" starts another pass
}

export default function () {
  doorScanFlow();
}
