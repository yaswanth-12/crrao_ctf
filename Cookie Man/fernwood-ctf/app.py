"""
Fernwood Academy Portal — CTF Challenge "Who Are You?"
--------------------------------------------------------
A beginner-friendly web security challenge about session/cookie trust.

INSTRUCTOR NOTE (remove or keep out of any deployed source bundle
that participants can browse, e.g. via a public git repo):
This app is intentionally vulnerable. After login it stores the
user's role in a plain, unsigned cookie and later authorizes access
to the staff-only "Teacher Lounge" page by reading that cookie value
directly — instead of looking up the authenticated user's role on
the server. Anyone who edits the cookie in their browser can grant
themselves the "admin" role and reach the flag. This mirrors a real
and common class of bug: trusting client-supplied data for
authorization decisions.

Do not reuse this pattern in a real application. In production,
authorization must be decided from server-side session state (or a
signed/encrypted token verified server-side), never from a raw
client-editable value.
"""

import time
import threading
from flask import Flask, request, redirect, url_for, render_template, make_response

app = Flask(__name__)

FLAG = "FLAG{d0nt_trust_the_hall_pass}"

USERS = {}

COOKIE_MAX_AGE = 60 * 60 * 4

def cleanup_users():
    while True:
        time.sleep(60)
        now = time.time()
        to_delete = []
        for username, data in USERS.items():
            # 1800 seconds = 30 minutes
            if now - data.get("timestamp", now) > 1800:
                to_delete.append(username)
        for username in to_delete:
            del USERS[username]

# Start daemon thread globally so it runs under Gunicorn as well
cleanup_thread = threading.Thread(target=cleanup_users, daemon=True)
cleanup_thread.start()


def get_role():
    return request.cookies.get("role")


def get_username():
    return request.cookies.get("username", "student")


@app.route("/")
def index():
    if get_role():
        return redirect(url_for("dashboard"))
    return redirect(url_for("login"))


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "GET":
        expired = request.args.get("expired")
        return render_template("login.html", error=None, expired=expired)

    username = request.form.get("username", "")
    password = request.form.get("password", "")
    user = USERS.get(username)

    if not user or user["password"] != password:
        return render_template("login.html", error="Incorrect username or password."), 401

    resp = make_response(redirect(url_for("dashboard")))
    resp.set_cookie("username", username, max_age=COOKIE_MAX_AGE)
    resp.set_cookie("role", user["role"], max_age=COOKIE_MAX_AGE)
    return resp


@app.route("/register", methods=["GET", "POST"])
def register():
    if request.method == "GET":
        return render_template("register.html", error=None)

    username = request.form.get("username", "")
    password = request.form.get("password", "")

    if not username or not password:
        return render_template("register.html", error="Username and password are required."), 400

    if username in USERS:
        return render_template("register.html", error="Username already exists."), 409

    USERS[username] = {"password": password, "role": "student", "timestamp": time.time()}
    return redirect(url_for("login"))


@app.route("/logout")
def logout():
    resp = make_response(redirect(url_for("login")))
    resp.delete_cookie("username")
    resp.delete_cookie("role")
    return resp


@app.route("/dashboard")
def dashboard():
    role = get_role()
    username = get_username()
    if not role or not username or username not in USERS:
        resp = make_response(redirect(url_for("login", expired=1)))
        resp.delete_cookie("username")
        resp.delete_cookie("role")
        return resp
    return render_template("dashboard.html", role=role, username=username)


@app.route("/teacher-lounge")
def teacher_lounge():
    role = get_role()
    username = get_username()
    if not role or not username or username not in USERS:
        resp = make_response(redirect(url_for("login", expired=1)))
        resp.delete_cookie("username")
        resp.delete_cookie("role")
        return resp

    if role in ["admin", "teacher", "principle", "faculty"]:
        return render_template("teacher_lounge.html", role=role, flag=FLAG)

    return render_template("denied.html", role=role), 403


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5004, debug=False)
