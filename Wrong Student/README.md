# Q2 — "The Wrong Student"

**Category:** Web · Broken Access Control (IDOR)
**Difficulty:** Easy
**Skills taught:** Q1 taught enumeration — finding things the developer didn't link.
Q2 teaches the next lesson: recognizing when an application forgets to check
*who* is allowed to see *what*.

---

## Player-facing description

Use this on the CTF scoreboard / challenge card exactly as written — it sets
up the story without naming the vulnerability class.

> ### The Wrong Student
>
> CR Rao Student Services just launched a new portal where students can log
> in and view their own certificates and records.
>
> You've been given a working student account. Everything about the portal
> looks normal — until you start paying attention to *what the page asks for*
> when you open your certificate.
>
> The administrator insists that every student can only ever see their own
> records.
>
> Prove them wrong, and see what else the portal is hiding.
>
> **Login:** `1042` / `student1042`
> **URL:** `http://<host>:5000/`

This works because it tells the player *what to do* (log in, look at your
certificate, question the portal's confidence) without ever saying "IDOR,"
"parameter tampering," or "change the ID." They have to notice that
themselves — that's the whole exercise.

Credentials are handed out only on the challenge card, not on the login
page itself — the portal should look like something they've actually broken
into, not something that hands them the answer.

---

## Hints (release progressively, deduct points per hint)

**Hint 1 — small deduction**
> You're signed in as student `1042`. Open "My Certificates" and look closely
> at the page's address bar.

**Hint 2 — medium deduction**
> Read the Registrar Notices on your dashboard carefully. One of them names
> a specific certificate. What happens if you view that certificate's ID
> yourself?

**Hint 3 — free / no deduction**
> The certificate page checks whether a record *exists*. It never checks
> whether the record belongs to *you*.

---

## Intended solve path

1. Log in with the given credentials (`1042` / `student1042`).
2. Open **My Certificates** → lands on `/certificate?id=1042`.
3. Notice `/profile` has no `id` in its URL, but `/certificate` does — the
   inconsistency is the tell.
4. Read the **Registrar Notices** bulletin on the dashboard. It's plain text,
   not a list of links — but one entry mentions `CERT-1044` was "re-issued
   after a manual administrative review." That's the nudge, not a shortcut:
   the player still has to make the connection and edit the URL themselves.
5. Change the `id` query parameter to `1044`.
6. Student `1044` (Ravi Teja) has a certificate with a "verification note"
   containing the flag.

```
FLAG{idor_the_wrong_student}
```

**My Marks** and **My Applications** are real, populated pages now (grades,
CGPA history, internship application status) — both correctly scoped to
`session["student_id"]`, same as `/profile`. They don't lead anywhere on
their own; they exist so the portal has more than one page worth clicking
into, and so a player who pokes at *their* IDs on those pages learns that
tampering doesn't do anything there — reinforcing that the flaw is specific
to `/certificate`, not a property of the whole app.

## Root cause (for the writeup / debrief)

`/certificate` trusts the client-supplied `id` and never compares it to the
authenticated session:

```python
# vulnerable
target_id = int(request.args.get("id"))
cert = get_certificate(target_id)     # no ownership check
```

```python
# fixed
target_id = int(request.args.get("id"))
if target_id != session["student_id"]:
    abort(403)
cert = get_certificate(target_id)
```

`/profile` is included deliberately as a working counter-example: it reads
the student entirely from `session["student_id"]` and takes no `id`
parameter at all, so it can't be tampered with. Pointing this out in the
debrief is a good way to cement the lesson — the fix isn't "hide the ID,"
it's "always check the ID against who's logged in."

---

## Running it

**Locally**

```bash
pip install -r requirements.txt
python app.py        # creates portal.db on first run
# visit http://localhost:5000
```

**With Docker**

```bash
docker build -t wrong-student .
docker run -p 5000:5000 wrong-student
```

Every account uses the password pattern `student<id>` (e.g. student `1047` →
password `student1047`), in case you want to hand out a different account
per team. Only `1042` needs to be published to players.

## Notes for organizers

- The database is recreated from scratch (`portal.db`) only if it doesn't
  already exist, so restarting the container mid-event won't reset progress
  or regenerate the flag differently.
- Fourteen student accounts exist (`1038`–`1051`). The dashboard subtitle
  states the total headcount, and the Registrar Notices bulletin names one
  specific certificate (`CERT-1044`) in prose — no clickable list of IDs
  anywhere. A participant who manually tries nearby numbers will just find
  ordinary, non-flag certificates, which is fine and reinforces that this is
  about a logic flaw, not a hidden needle in a huge haystack.
- Marks and Applications data is generated deterministically per student ID
  (same student always sees the same grades/applications) purely for
  realism — there's no vulnerability on those two routes.
- `app.secret_key` is a placeholder. Rotate it if you reuse this outside a
  disposable CTF environment.
