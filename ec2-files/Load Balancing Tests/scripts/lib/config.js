// Shared config for all challenge load-test scripts.
//
// Domain mapping is live — all hostnames below resolve to the EC2 instance
// and nginx handles TLS termination. All traffic goes over HTTPS (port 443).
// nginx's port-80 server block does nothing but redirect to HTTPS, so using
// http:// here would add a needless 301 round-trip on every request.
//
// Cookie isolation note: k6 (like a real browser) keys its cookie jar by
// the ACTUAL hostname in the URL. Each challenge has its own subdomain, so
// every challenge's session cookie stays isolated — no collisions even
// though Flask names all of them "session" by default.
//
// (The AI challenge doesn't use cookies — it's session_id in the JSON body
// — but it still needs its own subdomain to hit the right nginx server block.)

export const URLS = {
  vault: 'https://vault.ctf.crraoaimscs.ac.in',
  student: 'https://student.ctf.crraoaimscs.ac.in',
  door: 'https://door.ctf.crraoaimscs.ac.in',
  cookie: 'https://cookie.ctf.crraoaimscs.ac.in',
  ctfd: 'https://ctf.crraoaimscs.ac.in',
  ai: 'https://ai.ctf.crraoaimscs.ac.in',
};

// Small helper: random think-time between steps, in seconds.
// Real participants read, think, and type between requests — a load test
// with zero sleep is testing something closer to a stress-test/DoS than
// "realistic 150 participants." Keep these, tune down only for the
// dedicated burst/stress scripts (e.g. Forgotten Door's scan simulation).
export function thinkTime(minSec, maxSec) {
  return minSec + Math.random() * (maxSec - minSec);
}

export function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Common browser-ish headers so requests don't look like obviously bare
// script traffic in your access logs while you're eyeballing them.
export const COMMON_HEADERS = {
  'User-Agent': 'k6-loadtest/1.0 (CTF pre-event capacity test)',
};