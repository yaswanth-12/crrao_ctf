# Q1 — The Forgotten Door

**Category:** Web · Recon &nbsp;|&nbsp; **Difficulty:** ★☆☆☆☆ (Beginner)

## Scenario

Acme Systems' IT admin left you a note:

> "I forgot the credentials, but I know I saved them on one of our
> internal pages. The name of that page is in `onboarding-packet.txt`
> somewhere — I just can't remember which word it was."

## Your task

Find the page, get the credentials, log in, and get the flag.

**Target:** `http://<challenge-host>/login`
**Provided:** `onboarding-packet.txt` — a list of common words. One of
them is the name of a real, hidden page on this site.

**Flag format:** `FLAG{...}`

Once you're logged in, you'll be redirected to the `/dashboard` where the flag is shown.

## Hints

<details>
<summary>Hint 1 — 10 points</summary>

The page holding the credentials isn't linked from anywhere on the
site. Visiting thousands of guesses by hand isn't realistic — what
kind of tool checks many URLs automatically?
</details>

<details>
<summary>Hint 2 — 5 points</summary>

Tools like `ffuf`, `gobuster`, or `dirb` take a wordlist and a target
URL, then test every word in the list as a path, one request per word.
</details>

<details>
<summary>Hint 3 — 0 points</summary>

Try:
```
ffuf -u http://<challenge-host>/FUZZ -w onboarding-packet.txt -mc 200
```
A response of `200` means the page exists. Everything else will 404.
Visit whatever it finds.
</details>
