// Shared config for all challenge load-test scripts.
//
// IMPORTANT: these URLs assume you've added the following line to your
// /etc/hosts (or C:\Windows\System32\drivers\etc\hosts on Windows) so that
// each challenge resolves to a real, distinct hostname pointing at your
// local nginx — exactly like production, just resolved locally instead of
// via real DNS:
//
//   127.0.0.1  vault.ctf.local student.ctf.local door.ctf.local cookie.ctf.local ctfd.ctf.local ai.ctf.local
//
// This matters, not just for realism: k6 (like a real browser) keys its
// cookie jar by the ACTUAL hostname in the URL. If we instead pointed every
// request at http://localhost:8080 and only faked the Host header, every
// challenge's session cookie (they're all named "session" — Flask's
// default) would collide in the same jar. Real distinct hostnames avoid
// that entirely and mirror how participants will actually connect.
//
// (The AI challenge itself doesn't use cookies — it's session_id in the
// JSON body — but it still needs its own hostname to reach the right
// nginx server block.)

const PORT = __ENV.PORT || '8080';

export const URLS = {
  vault: `http://vault.ctf.local:${PORT}`,
  student: `http://student.ctf.local:${PORT}`,
  door: `http://door.ctf.local:${PORT}`,
  cookie: `http://cookie.ctf.local:${PORT}`,
  ctfd: `http://ctfd.ctf.local:${PORT}`,
  ai: `http://ai.ctf.local:${PORT}`,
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