# Q5 — "Who Are You?" (Fernwood Academy Portal)

**Category:** Web — Session & Cookie Trust
**Difficulty:** Easy → Medium (first-CTF friendly)
**Estimated time:** 10–20 min (experienced) / 30–60 min (first-timer, with hints)

## Learning objective

Client-controlled data must never be trusted for authorization. If a value can
be edited by the user (a cookie, a hidden form field, a query parameter), the
server cannot treat it as proof of who someone is.

## Setting

Fernwood Academy just launched a new student & staff portal. Students can log
in, check their courses and grades, and see (but not enter) a locked
"Teacher Lounge." Somewhere in the plumbing, the portal is a little too
trusting of what it's told.

## Challenge description (for CTFd)

> ### Who Are You?
>
> Fernwood Academy's new student portal is live! Log in, check your grades,
> and see what's new — but stay out of the Teacher Lounge. It's staff only.
> Probably.
>
> **Target:** `http://q5.ctf.example.com` *(replace with your deployed URL)*
> **Flag format:** `FLAG{...}`

Don't tell participants to "inspect the cookies" — let the Teacher Lounge
card on the dashboard (with its little rattling padlock) invite curiosity on
its own, and let them find the mechanism themselves via DevTools or Burp.

## Intended solve path

1. Register a new account, log in, and land on the dashboard.
2. Open DevTools → Application/Storage → Cookies (or a Burp proxy) and
   notice a plain cookie: `role=student`.
3. Click "Try to enter →" on the Teacher Lounge card, get a 403 "Staff only"
   page — same `role` cookie is echoed at the bottom of the page as a nudge.
4. Edit the cookie value to `role=admin` (DevTools cookie editor, or
   intercept-and-modify in Burp) and reload `/teacher-lounge`.
5. The Teacher Lounge renders and shows the flag.

**Flag:** `FLAG{d0nt_trust_the_hall_pass}`

## Hints (release progressively)

1. *"The portal remembers who you are between pages. Where might it be
   keeping that note?"*
2. *"Open your browser's dev tools and look at what's stored for this
   site — specifically under Application → Cookies."*
3. *"You found a cookie that looks like it holds your role. What happens
   if you're allowed to write your own hall pass?"*

## Why this works well for a first CTF

Participants don't need SQL injection, XSS, reverse engineering, or crypto —
just curiosity and a browser's built-in cookie editor. The concept
generalizes immediately: *never let the client tell the server who it is.*

## Design notes

- The **role chip** in the top bar has a hover tooltip ("Your portal
  remembers this between pages...") that nudges curious players toward
  DevTools without spelling out "cookie."
- The **Teacher Lounge card** uses a subtly animated padlock and warm accent
  color to read as "interesting but not scary" — approachable, not another
  gray error box.
- The **403 and flag pages** both print the current `role` value in a small
  monospace line at the bottom (`portal session role: ...`) so participants
  get direct, readable feedback on what the server is seeing.
- Cookie name is the plain, readable `role` (not `PHPSESSID` or an encoded
  token) on purpose — the lesson should click the moment they see it, not
  require decoding anything.

## Running it locally

```bash
cd fernwood-ctf
pip install -r requirements.txt
python app.py
# visit http://localhost:5000
```

## Deploying with Docker

```bash
cd fernwood-ctf
docker build -t fernwood-portal .
docker run -p 5000:5000 fernwood-portal
```

Point CTFd's target URL at wherever this container ends up (e.g. behind your
usual reverse proxy / one-container-per-team setup), and swap the flag in
`app.py` (`FLAG = "..."`) for your competition's real flag before deploying.

## Scope note

This app is deliberately vulnerable for teaching purposes only. Deploy it
in an isolated CTF environment, not alongside anything else that handles
real user data.
