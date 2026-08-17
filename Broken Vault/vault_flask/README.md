# The Broken Vault — Flask edition (v2: four independent pieces)

A four-part crypto CTF challenge with a Flask backend. The flag is split
into four pieces, and each piece is locked with a different, independent
technique — RSA, AES, a classic Symbol-font letter substitution, and a
repeating-key XOR. No piece depends on any other; solving Layer 3 doesn't
require anything recovered from Layers 1 or 2. All puzzle data lives
server-side, and every answer is checked on the server, not in the browser.

## Run it

```bash
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

Then open **http://127.0.0.1:5000**.

## How it works

- `app.py` holds the four flag pieces and everything needed to decrypt each
  one (RSA primes/exponent/ciphertext, AES key/IV/ciphertext, the Symbol
  font ciphertext, the XOR key/ciphertext) plus the expected plaintext
  answer for each. None of this is sent to the client until the session has
  reached that stage.
- Progress (`stage`, `solved`) lives in a signed Flask session cookie, so it
  survives a refresh and can't be edited client-side without breaking the
  signature.
- As each piece is solved, the server returns an updated "flag so far"
  string — recovered characters shown, everything else replaced with a
  redaction block — so the flag visibly assembles as you go.
- `GET /api/state` — current stage/progress, plus that stage's data only.
- `POST /api/start` — moves a fresh session from the intro to Layer 1.
- `POST /api/submit` — checks a submitted answer against the server-side
  expected value for the player's *current* stage (exact match, trimmed,
  case-sensitive — every answer is literal flag text now).
- `POST /api/reset` — clears the session back to the intro.

## The four locks

1. **RSA** — textbook RSA (primes given), decrypts straight to text.
2. **AES-128-CBC** — key and IV given, decrypts straight to text.
3. **Symbol font substitution** — each Latin letter maps to a Greek letter
   or math symbol from the classic Adobe "Symbol" font encoding (digits,
   underscores, and punctuation pass through unchanged). Decodable at
   dcode.fr/symbol-font.
4. **Repeating-key XOR** — key given, decrypts straight to text.

## Before deploying anywhere public

- Set a real, fixed `VAULT_SECRET_KEY` environment variable — a random key
  is generated per-run otherwise, which invalidates everyone's progress on
  every restart.
- Run behind a real WSGI server (e.g. `gunicorn app:app`) instead of the
  Flask development server, and put it behind HTTPS.
- This ships one fixed flag for everyone. If you want each player or team
  to get their own randomized pieces, that's a bigger change — generate
  the four ciphers per-session at `/api/start` time instead of using the
  fixed module-level constants.
