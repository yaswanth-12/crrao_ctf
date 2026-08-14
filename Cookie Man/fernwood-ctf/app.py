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

from flask import Flask, request, redirect, url_for, render_template, make_response

app = Flask(__name__)

FLAG = "FLAG{d0nt_trust_the_hall_pass}"

# In-memory user storage.
USERS = {}

COOKIE_MAX_AGE = 60 * 60 * 4  # 4 hours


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
        return render_template("login.html", error=None)

    username = request.form.get("username", "")
    password = request.form.get("password", "")
    user = USERS.get(username)

    if not user or user["password"] != password:
        return render_template("login.html", error="Incorrect username or password."), 401

    resp = make_response(redirect(url_for("dashboard")))
    # The portal "remembers" who you are by handing your role straight
    # back to your browser, then trusting whatever comes back later.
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

    USERS[username] = {"password": password, "role": "student"}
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
    if not role:
        return redirect(url_for("login"))
    return render_template("dashboard.html", role=role, username=get_username())


@app.route("/teacher-lounge")
def teacher_lounge():
    role = get_role()
    if not role:
        return redirect(url_for("login"))

    if role == "admin":
        return render_template("teacher_lounge.html", role=role, flag=FLAG)

    return render_template("denied.html", role=role), 403


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=False)
