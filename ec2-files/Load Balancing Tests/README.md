# CTF Load Test Suite (k6)

Realistic, multi-step load tests for all challenges **except AI Prompt
Injection** (excluded per your request since vLLM isn't wired up yet).
Each script models the actual solve path from your source code — real
form fields, real seeded credentials, real correct answers — not just
blind hammering of a URL.

## 1. Install k6

You're on Ubuntu, so no need for Homebrew — k6 has an official apt
repository. This is the current recommended method (Grafana simplified
it recently; older guides you may find online still show a
keyserver-based `gpg --recv-keys` step that's had reliability issues on
newer Ubuntu versions — the method below avoids that entirely):

```bash
sudo apt-get update
sudo apt-get install -y gnupg curl ca-certificates

curl -fsSL https://dl.k6.io/key.gpg | sudo gpg --dearmor -o /usr/share/keyrings/k6-archive-keyring.gpg
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list

sudo apt-get update
sudo apt-get install -y k6
```

Verify: `k6 version`

**If `apt-get update` complains about the k6 repo** (signature/keyring
errors), clear and retry cleanly rather than layering fixes on top of a
half-broken state:
```bash
sudo rm -f /usr/share/keyrings/k6-archive-keyring.gpg /etc/apt/sources.list.d/k6.list
# then re-run the curl/gpg/echo block above
```

**If apt still gives you trouble** (corporate proxy, firewall, etc.),
skip the package manager entirely — k6 ships as a single static binary:
```bash
curl -L https://github.com/grafana/k6/releases/latest/download/k6-linux-amd64.tar.gz -o k6.tar.gz
tar -xzf k6.tar.gz
sudo mv k6-*/k6 /usr/local/bin/k6
k6 version
```

## 2. Point challenge hostnames at your local nginx

Your nginx config routes by `server_name` (virtual hosting). For this to
work locally — and for k6's cookie jar to correctly keep each challenge's
session cookie separate (all four Flask apps use the same cookie name,
`session`) — each challenge needs to resolve to a **real, distinct
hostname**, not just a faked header.

Add this line to your hosts file:

**macOS/Linux** — `/etc/hosts`:
```
127.0.0.1  vault.ctf.local student.ctf.local door.ctf.local cookie.ctf.local ctfd.ctf.local
```

**Windows** — `C:\Windows\System32\drivers\etc\hosts` (as Administrator), same line.

Then confirm your stack is up (`docker compose up -d`) and nginx is
listening on `localhost:8080` as in your `compose.yml`.

Sanity check before running any load test:
```bash
curl -I http://vault.ctf.local:8080/
curl -I http://ctfd.ctf.local:8080/
```
Both should return `200` (or a redirect), not a connection error.

## 3. Files

```
scripts/
  lib/config.js                       shared URLs + helpers
  01-broken-vault.js                  Challenge 1 — crypto, 4 stages
  02-wrong-student.js                 Challenge 2 — IDOR
  03a-forgotten-door-normal.js        Challenge 3 — normal browsing traffic
  03b-forgotten-door-scan-burst.js    Challenge 3 — gobuster/ffuf-style burst
  04-cookie-man.js                    Challenge 4 — cookie manipulation
  05-ctfd.js                          CTFd platform — register/login/browse/scoreboard
  full-event-simulation.js            ALL of the above running together
```

Every script can run **standalone** (to isolate and stress-test one
challenge specifically) or as part of the **combined** simulation.

## 4. Run individual challenge tests

Useful for finding exactly where a specific nginx zone's limit sits,
without other traffic muddying the picture:

```bash
k6 run scripts/01-broken-vault.js
k6 run scripts/02-wrong-student.js
k6 run scripts/03a-forgotten-door-normal.js
k6 run scripts/03b-forgotten-door-scan-burst.js
k6 run scripts/04-cookie-man.js
k6 run scripts/05-ctfd.js
```

Every script accepts `VUS` and `DURATION` overrides:
```bash
k6 run -e VUS=50 -e DURATION=5m scripts/04-cookie-man.js
```

**03b (the scan burst) also accepts `REQS_PER_BURST`** — how many rapid
path guesses each "scanning" VU fires per iteration (default 60):
```bash
k6 run -e VUS=25 -e REQS_PER_BURST=100 scripts/03b-forgotten-door-scan-burst.js
```
Push this one hardest if you want to specifically validate the
`forgotten_door` nginx zone (`rate=500r/s burst=1000`) — this script's
entire purpose is finding out whether that ceiling holds.

## 5. Run the full 150-participant simulation

```bash
k6 run scripts/full-event-simulation.js
```

Default timeline: 2 min ramp-up → 15 min hold at peak → 2 min ramp-down
(~19 min total). VU allocation across scenarios reflects your real
numbers:

| Scenario | VUs | Represents |
|---|---|---|
| Broken Vault | 25 | |
| Wrong Student | 25 | |
| Forgotten Door (normal) | 5 | |
| Forgotten Door (scanning) | 20 | |
| Cookie Man | 25 | |
| CTFd | 50 | Everyone touches this throughout |
| **Total** | **150** | |

Tune the timeline:
```bash
k6 run -e RAMP_UP=1m -e HOLD=10m -e RAMP_DOWN=1m scripts/full-event-simulation.js
```

Run this one **last**, after you've cleared any obvious issues with the
individual scripts — it's the one that matters most since it reflects
everyone hitting the event at once, but it's harder to diagnose a
specific bottleneck from if something's already broken at the
single-challenge level.

## 6. Watch resource usage while a test runs

In a separate terminal, while any test above is running:

```bash
# Container-level CPU/RAM — this is your actual "how much do I need" answer
docker stats

# Watch for rate-limit or connection-level failures in real time
docker compose exec nginx tail -f /var/log/nginx/access.log
```

In the nginx access log, specifically grep for the status codes that
indicate you're hitting a ceiling:
```bash
docker compose exec nginx sh -c "grep -c ' 429 ' /var/log/nginx/access.log"   # rate-limited
docker compose exec nginx sh -c "grep -c ' 503 ' /var/log/nginx/access.log"   # connection/queue overflow
```
A handful of 429s during the Forgotten Door scan burst is fine (some
guesses genuinely should get throttled if a "scanner" gets carried away)
— what you're watching for is 429/503s bleeding into the OTHER
challenges' traffic during the combined run, which would mean the shared
college-WiFi IP zones are too tight.

## 7. Reading k6's own output

At the end of each run, k6 prints a summary. The numbers that matter most:

- **`http_req_failed`** — should stay near 0% outside the scan-burst
  script (where some 404s/429s are expected and fine)
- **`http_req_duration` p(95)** — 95th percentile response time; this is
  what a "typical slow request" felt like, more useful than the average
  for spotting real user-facing pain
- **`checks`** — pass rate on the specific assertions in each script
  (e.g., "login succeeds", "teacher lounge granted after cookie edit") —
  if these start failing under load, that's an application-level
  problem, not just an infra capacity one

If `http_req_duration` climbs steadily as VUs ramp up but `http_req_failed`
stays low, you're finding a *soft* capacity ceiling (things get slow).
If `http_req_failed` spikes suddenly, you've found a *hard* ceiling
(nginx zone limit, gunicorn worker exhaustion, or the container running
out of CPU/RAM) — check `docker stats` at that exact timestamp to see
which resource maxed out first.

## 8. Known gaps (by design, not oversight)

- **AI Prompt Injection is excluded**, per your request — add it once
  vLLM is wired up; happy to write that script when you're ready.
- **CTFd flag submission isn't scripted.** CTFd's submit endpoint needs a
  CSRF token whose exact source (meta tag vs. injected JS variable)
  varies by CTFd version. Rather than guess and risk a script that
  silently fails, this suite covers what dominates CTFd's real traffic
  anyway (login, browsing, scoreboard refresh) and skips the
  comparatively rare submit action. Tell me your CTFd version and I'll
  add it precisely.
- **CTFd Teams mode isn't handled.** If your CTFd instance is configured
  for Teams (matches your 40-teams-of-4 setup) rather than Users mode,
  there's a team create/join step after registration that isn't
  included — confirm your `user_mode` setting and I'll add it.
