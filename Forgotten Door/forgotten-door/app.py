import os
from flask import Flask, render_template, request, redirect, url_for, session, Response

app = Flask(__name__)
app.secret_key = os.urandom(24)  # sessions reset on restart — fine for a CTF instance

# --- Challenge config -------------------------------------------------
FLAG = "FLAG{y0u_f0und_th3_f0rg0tten_d00r}"
VALID_USERNAME = "newhire"
VALID_PASSWORD = "Welcome2026!"

NOTES_CONTENT = """Internal Note — IT Support Ticket #4471
----------------------------------------
Temporary portal credentials (until reset):

  Username: newhire
  Password: Welcome2026!

Reminder: don't leave this lying around next time.
"""
# ------------------------------------------------------------------------




@app.route("/dashboard")
def dashboard():
    authenticated = session.get("authenticated", False)
    if not authenticated:
        return redirect(url_for("login"))
    return render_template(
        "index.html",
        authenticated=True,
        username=session.get("username"),
        flag=FLAG,
    )


@app.route("/login", methods=["GET", "POST"])
def login():
    error = None
    if request.method == "POST":
        username = request.form.get("username", "")
        password = request.form.get("password", "")
        if username == VALID_USERNAME and password == VALID_PASSWORD:
            session["authenticated"] = True
            session["username"] = username
            return redirect(url_for("dashboard"))
        error = "Incorrect username or password."
    return render_template("login.html", error=error)


@app.route("/logout")
def logout():
    session.clear()
    return redirect(url_for("login"))


# Hidden on purpose: not linked from anywhere on the site. Only reachable
# by enumerating the wordlist against the target.
@app.route("/notes")
def notes():
    return Response(NOTES_CONTENT, mimetype="text/plain")


@app.errorhandler(404)
def not_found(_e):
    return render_template("404.html"), 404


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=4000, debug=False)
