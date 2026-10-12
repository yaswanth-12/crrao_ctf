# Q5 — "Who Are You?" (Fernwood Academy Portal — JWT Cracking)

**Category:** Web — JWT Token Cracking / Broken Authentication
**Difficulty:** Easy → Medium
**Estimated time:** 15–30 min

## Learning objective

Cryptographic signatures (such as JWT HMAC-SHA256 signatures) only protect token
integrity if the signing secret is strong and unpredictable. When a weak secret
(e.g., `secret`, `password`, dictionary words) is used, attackers can crack the key
offline and forge valid tokens with elevated privileges.

## Setting

Fernwood Academy just launched a new student & staff portal. Students can log
in, check their courses and grades, and see (but not enter) a locked
"Teacher Lounge." Somewhere in the plumbing, the portal relies on a JSON Web Token
(JWT) signed with a very weak secret key.

## Challenge description (for CTFd)

> ### Who Are You?
>
> Fernwood Academy's new student portal is live! Log in, check your grades,
> and see what's new — but stay out of the Teacher Lounge. It's staff only.
> Probably.
>
> **Target:** `http://q5.ctf.example.com` *(replace with your deployed URL)*
> **Flag format:** `FLAG{...}`

## Intended solve path

1. Register a new account, log in, and land on the dashboard.
2. Open DevTools → Application/Storage → Cookies (or inspect HTTP traffic) and
   notice the `token` cookie containing a JWT (`eyJ...`).
3. Click "Try to enter →" on the Teacher Lounge card, get a 403 "Staff only"
   page — `portal session role: student` is shown at the bottom.
4. Crack the JWT secret key:
   - Using `jwt_tool`:
     `python3 jwt_tool.py <TOKEN> -C -d /usr/share/wordlists/rockyou.txt`
   - Using `john`:
     `john --format=HMAC-SHA256 jwt.txt --wordlist=/usr/share/wordlists/rockyou.txt`
   - Using `hashcat`:
     `hashcat -m 16500 jwt.txt /usr/share/wordlists/rockyou.txt`
    - The secret is cracked as `cookiemonster`.
5. Forge a new token with `"role": "admin"`:
   - Using `jwt_tool`:
     `python3 jwt_tool.py <TOKEN> -T -S hs256 -p "cookiemonster"` (or edit payload and sign with `cookiemonster`)
   - Or using Python / https://jwt.io with secret `cookiemonster`:
     Payload: `{"username": "<your_user>", "role": "admin"}`
6. Update the `token` cookie in the browser to the forged JWT and reload `/teacher-lounge`.
7. The Teacher Lounge renders and reveals the flag!

**Flag:** `FLAG{d0nt_trust_the_hall_pass}`

## Hints (release progressively)

1. *"The portal remembers who you are with a signed session token in your cookies. Have you inspected its contents?"*
2. *"The token is a JWT (JSON Web Token) signed using HMAC-SHA256. Can signatures with weak secrets be cracked?"*
3. *"Standard password cracking wordlists like rockyou.txt make quick work of weak HMAC secrets. Try jwt_tool, john, or hashcat."*

## Why this works well for a CTF

JWT secret cracking is one of the most practical and educational web security challenges:
participants learn how JWTs are structured (Header, Payload, Signature), how HMAC verification
works, and how offline brute-force attacks against weak keys can lead to complete privilege escalation.

## Design notes

- The **role chip** in the top bar has a hover tooltip nudging players toward browser storage.
- The **Teacher Lounge card** provides clear feedback when access is denied (403) and displays the current role.
- The **token cookie** uses standard HS256 JWT format with `cookiemonster` (from rockyou.txt) as the key.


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
