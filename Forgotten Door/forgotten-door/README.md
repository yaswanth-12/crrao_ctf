# Q1 — The Forgotten Door

A beginner-friendly web recon challenge. Participants are handed the
`/login` URL and a wordlist directly — the discovery step is finding
*where the credentials live*, not finding the login page itself.

## Run it

```bash
pip install -r requirements.txt
python app.py
```

Visit `http://localhost:5000/login`. Point participants at wherever
you deploy this — no database, no persistent state beyond a login
cookie.

## What's inside

| Path | What happens |
|---|---|
| `/login` | Given directly to participants. Real form, server-side auth. |
| `/dashboard` | Authenticated dashboard. Shows the flag along with the operations data once you're signed in. |
| `/notes` | Only discoverable via directory enumeration. Contains the demo credentials. |
| anything else | 404 |

`onboarding-packet.txt` is a copy of dirb's `common.txt` wordlist
(4,613 entries, `notes` included) — hand this to participants alongside
the `/login` link.

## Change the flag / credentials

Edit the constants at the top of `app.py`:

```python
FLAG = "FLAG{y0u_f0und_th3_f0rg0tten_d00r}"
VALID_USERNAME = "newhire"
VALID_PASSWORD = "Welcome2026!"
```

## Verify the intended solve before shipping it

```bash
ffuf -u http://localhost:5000/FUZZ -w onboarding-packet.txt -mc 200 -fc 404
```

should surface `notes` (plus a couple of harmless real paths like
`static`), confirming the enumeration step actually works. Then:

```bash
curl http://localhost:5000/notes
```

should return the credentials, and posting them to `/login` should
redirect to `/dashboard` with the flag visible.
