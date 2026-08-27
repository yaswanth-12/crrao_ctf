"""
The Broken Vault — Flask backend (v2: four independent pieces).

The vault keeper split the flag into four pieces and locked each one with a
different, weak technique. The pieces don't feed into each other — solving
Layer 2 does not require anything from Layer 1. All puzzle data lives only
in server memory; the client receives a stage's data only once the session
has reached that stage, and every submitted answer is checked here.
"""
import os
import secrets

from flask import Flask, jsonify, render_template, request, session

app = Flask(__name__)
app.secret_key = os.environ.get("VAULT_SECRET_KEY", "static-secret-for-ctf-vault")

# ---------------------------------------------------------------------------
# Puzzle constants — server-side only.
# ---------------------------------------------------------------------------
FLAG = 'FLAG{7h3_br0k3n_v4ul7_w4s_n3v3r_45_53cur3_45_7h3_k33p3r_7h0ugh7}'

ANSWERS = {1: 'FLAG{7h3_br0k3n_', 2: 'v4ul7_w4s_n3v3r_', 3: '45_53cur3_45_7h3', 4: '_k33p3r_7h0ugh7}'}

PARTS = ['FLAG{7h3_br0k3n_', 'v4ul7_w4s_n3v3r_', '45_53cur3_45_7h3', '_k33p3r_7h0ugh7}']  # ANSWERS[1..4] in flag order, indexed 0..3

STAGE_DATA = {1: {'kicker': 'Layer 1 / 4 · RSA', 'title': 'The first drawer', 'clue': "He didn't trust any single lock enough to hold the whole thing. This drawer got prime numbers.", 'intro': 'This piece is protected with textbook RSA — same approach as ever, just applied to real, readable text this time instead of a hidden ciphertext. Both primes, the exponent, and the ciphertext are given below.', 'fields': [{'label': 'p', 'value': '4578184770396426499837'}, {'label': 'q', 'value': '3836406622114740493681'}, {'label': 'e', 'value': '17'}, {'label': 'ciphertext', 'value': '13790317082956074686947107013949425396689373'}], 'instructions': 'Compute n = p×q, φ(n) = (p−1)(q−1), then d = e⁻¹ mod φ(n). Decrypt with m = c^d mod n, then convert that integer back to text.', 'placeholder': 'recovered text', 'hints': ['Same math as always — d is the modular inverse of e mod φ(n).', "Once you have m as an integer, it's just ASCII bytes wearing a costume. Most RSA calculators have a “display as character string / text” option that converts it for you automatically — try that before converting anything by hand."]}, 2: {'kicker': 'Layer 2 / 4 · AES', 'title': 'The second drawer', 'clue': 'One password for every lock he ever built. This one, at least, still needed a key.', 'intro': "AES-128-CBC again — key and IV both given below. The plaintext underneath happens to be exactly one block long, so don't be surprised if the ciphertext comes out to two blocks; padding needs somewhere to go even when the message already fits perfectly.", 'fields': [{'label': 'mode', 'value': 'CBC'}, {'label': 'key', 'value': 'N3wV4ultK3y2026!'}, {'label': 'iv (hex)', 'value': '00000000000000000000000000000000'}, {'label': 'ciphertext (hex)', 'value': '279e7e19894741609962067ebafbe91a23f2f8c64a35779a8a2e4b5266e8bbbb'}], 'instructions': 'Decrypt with AES-128-CBC and strip the PKCS#7 padding. The result is plain text this time — no further conversion needed.', 'placeholder': 'recovered text', 'hints': ['Enter the key as UTF8 / plain text, not hex — same as always.', "If the output looks like readable text with a few odd characters tacked on the end, that's unstripped padding. Leaving the tool's output mode on “Raw” or “Text” usually handles this automatically."]}, 3: {'kicker': 'Layer 3 / 4 · Symbol substitution', 'title': 'The third drawer', 'clue': "Numbers stayed numbers. Letters didn't. He always did like Greek.", 'intro': 'This piece was run through the old Symbol typeface — a font where every Latin letter quietly renders as a Greek letter or math symbol instead. Digits, underscores, and punctuation are untouched; only the letters changed.', 'fields': [{'label': 'cipher', 'value': '45_53χυρ3_45_7η3'}], 'instructions': "dcode.fr/symbol-font has a decoder built for exactly this. Try pasting the text below directly into its decode box — if it doesn't register, click the matching symbols in their grid one at a time instead.", 'placeholder': 'recovered text', 'hints': ['Only the letters were substituted — any digits, underscores, or punctuation you see are already correct as-is, no conversion needed.', 'The substitution is one-to-one: the same letter always becomes the same symbol, everywhere it appears. Spot one you recognize and the rest start falling into place.']}, 4: {'kicker': 'Layer 4 / 4 · XOR', 'title': 'The last drawer', 'clue': 'Still not really encryption. Still his favorite trick.', 'intro': "One more repeating-key XOR — same idea as always. Key's below, ciphertext is hex.", 'fields': [{'label': 'key', 'value': 'GLASSWING'}, {'label': 'ciphertext (hex)', 'value': '1827726023643b11702f7c34343b6034'}], 'instructions': 'XOR each byte of the ciphertext with the repeating key. The result is plain text — no further decoding needed.', 'placeholder': 'recovered text', 'hints': ['XOR reverses itself: ciphertext_byte ⊕ key_byte = plaintext_byte.', 'In Python: bytes(b ^ key[i % len(key)] for i, b in enumerate(data)).decode()']}}


def assembled_preview(solved):
    """Build a 'flag so far' string: recovered pieces shown, others redacted."""
    out = []
    for i in range(4):
        out.append(PARTS[i] if solved[i] else "\u2591" * len(PARTS[i]))
    return "".join(out)


def current_state():
    stage = session.get("stage", 0)
    solved = session.get("solved", [False, False, False, False])
    return stage, solved


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------
@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/state")
def api_state():
    stage, solved = current_state()
    resp = {
        "stage": stage,
        "solved": solved,
        "progress": assembled_preview(solved),
    }
    if 1 <= stage <= 4:
        resp["stageData"] = STAGE_DATA[stage]
    elif stage >= 5:
        resp["flag"] = FLAG
    return jsonify(resp)


@app.route("/api/start", methods=["POST"])
def api_start():
    stage, solved = current_state()
    if stage == 0:
        session["stage"] = 1
        session["solved"] = [False, False, False, False]
        stage = 1
        solved = [False, False, False, False]
    return jsonify({
        "stage": stage,
        "solved": solved,
        "progress": assembled_preview(solved),
        "stageData": STAGE_DATA.get(stage),
    })


@app.route("/api/submit", methods=["POST"])
def api_submit():
    stage, solved = current_state()
    if stage < 1 or stage > 4:
        return jsonify({"error": "No active layer for this session."}), 400

    payload = request.get_json(silent=True) or {}
    raw = str(payload.get("answer", ""))
    candidate = raw.strip()
    expected = ANSWERS[stage]

    if candidate and candidate == expected:
        solved[stage - 1] = True
        session["solved"] = solved
        session["stage"] = stage + 1
        session.modified = True

        resp = {"correct": True, "progress": assembled_preview(solved)}
        if stage < 4:
            resp["nextStageData"] = STAGE_DATA[stage + 1]
            resp["nextStage"] = stage + 1
        else:
            resp["flag"] = FLAG
            resp["nextStage"] = 5
        return jsonify(resp)

    return jsonify({"correct": False, "message": "Incorrect \u2014 that drawer stays shut."})


@app.route("/api/reset", methods=["POST"])
def api_reset():
    session.clear()
    return jsonify({"ok": True})


if __name__ == "__main__":
    debug = os.environ.get("VAULT_DEBUG", "0") == "1"
    app.run(debug=debug, host="0.0.0.0", port=5001)
