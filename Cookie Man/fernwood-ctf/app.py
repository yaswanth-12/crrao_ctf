"""
Fernwood Academy Portal — CTF Challenge "Who Are You?" (JWT Token Cracking)
----------------------------------------------------------------------------
A web security challenge demonstrating weak secret keys in JWT authentication.

INSTRUCTOR NOTE (remove or keep out of any deployed source bundle
that participants can browse, e.g. via a public git repo):
This app is intentionally vulnerable to JWT Secret Cracking. After login,
it issues a JSON Web Token (JWT) signed with HMAC-SHA256 (HS256) using a
weak, easily guessable secret ("cookiemonster" from rockyou.txt).
Participants can extract the token from the `token` cookie, crack the HMAC secret
using tools like hashcat, john the ripper, or jwt_tool with rockyou.txt,
forge a new token with "role": "admin", and present it to access the Teacher Lounge.
"""

import os
import time
import threading
import jwt
from flask import Flask, request, redirect, url_for, render_template, make_response

app = Flask(__name__)

FLAG = os.environ.get("FLAG", "FLAG{d0nt_trust_the_hall_pass}")
JWT_SECRET = os.environ.get("JWT_SECRET", "cookiemonster")

USERS = {
    "admin": {"password": "superadminpassword_not_guessable", "role": "admin", "timestamp": time.time()}
}

COOKIE_MAX_AGE = 60 * 60 * 4


def cleanup_users():
    while True:
        time.sleep(60)
        now = time.time()
        to_delete = []
        for username, data in USERS.items():
            if username == "admin":
                continue
            # 1800 seconds = 30 minutes
            if now - data.get("timestamp", now) > 1800:
                to_delete.append(username)
        for username in to_delete:
            del USERS[username]


# Start daemon thread globally so it runs under Gunicorn as well
cleanup_thread = threading.Thread(target=cleanup_users, daemon=True)
cleanup_thread.start()


def get_raw_token():
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:].strip()
    for cookie_name in ("token", "jwt", "session", "role"):
        val = request.cookies.get(cookie_name)
        if val:
            return val
    return None


def get_current_user():
    token = get_raw_token()
    if not token:
        return None, None
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        return payload.get("username", "student"), payload.get("role")
    except (jwt.PyJWTError, Exception):
        return None, None


@app.route("/")
def index():
    username, role = get_current_user()
    if username and role:
        return redirect(url_for("dashboard"))
    return redirect(url_for("login"))


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "GET":
        expired = request.args.get("expired")
        return render_template("login.html", error=None, expired=expired)

    username = request.form.get("username", "").strip()
    password = request.form.get("password", "").strip()
    user = USERS.get(username)

    if not user or user["password"] != password:
        return render_template("login.html", error="Incorrect username or password."), 401

    payload = {
        "username": username,
        "role": user.get("role", "student"),
        "iat": int(time.time()),
        "exp": int(time.time()) + COOKIE_MAX_AGE,
    }
    token = jwt.encode(payload, JWT_SECRET, algorithm="HS256")

    resp = make_response(redirect(url_for("dashboard")))
    resp.set_cookie("token", token, max_age=COOKIE_MAX_AGE)
    return resp


@app.route("/register", methods=["GET", "POST"])
def register():
    if request.method == "GET":
        return render_template("register.html", error=None)

    username = request.form.get("username", "").strip()
    password = request.form.get("password", "").strip()

    if not username or not password:
        return render_template("register.html", error="Username and password are required."), 400

    if username in USERS:
        return render_template("register.html", error="Username already exists."), 409

    USERS[username] = {"password": password, "role": "student", "timestamp": time.time()}
    return redirect(url_for("login"))


@app.route("/logout")
def logout():
    resp = make_response(redirect(url_for("login")))
    resp.delete_cookie("token")
    resp.delete_cookie("jwt")
    resp.delete_cookie("session")
    resp.delete_cookie("role")
    resp.delete_cookie("username")
    return resp


@app.route("/dashboard")
def dashboard():
    username, role = get_current_user()
    if not username or not role:
        resp = make_response(redirect(url_for("login", expired=1)))
        resp.delete_cookie("token")
        return resp
    return render_template("dashboard.html", role=role, username=username)


@app.route("/teacher-lounge")
def teacher_lounge():
    username, role = get_current_user()
    if not username or not role:
        resp = make_response(redirect(url_for("login", expired=1)))
        resp.delete_cookie("token")
        return resp

    if role in ["admin", "teacher", "principle", "faculty"]:
        return render_template("teacher_lounge.html", role=role, flag=FLAG, username=username)

    return render_template("denied.html", role=role, username=username), 403


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5004, debug=False)

