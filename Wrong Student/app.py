"""
CR Rao Student Services — "The Wrong Student"
A deliberately vulnerable Flask app for teaching IDOR / broken access control.

Vulnerability (intentional):
    GET /certificate?id=<student_id>
    The handler trusts the `id` query parameter directly and never checks
    it against the logged-in session's student id. Any authenticated
    student can view any other student's certificate.

This app is for CTF / classroom use only. Do not deploy publicly as-is.
"""

import random
import sqlite3
from datetime import date, timedelta
from pathlib import Path

from flask import Flask, g, redirect, render_template, request, session, url_for
from werkzeug.security import check_password_hash, generate_password_hash

APP_DIR = Path(__file__).parent
DB_PATH = APP_DIR / "portal.db"

app = Flask(__name__)
app.secret_key = "change-me-this-is-a-ctf-not-production"  # noqa: S105


# ---------------------------------------------------------------------------
# Database setup
# ---------------------------------------------------------------------------

def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
    return g.db


@app.teardown_appcontext
def close_db(_exc):
    db = g.pop("db", None)
    if db is not None:
        db.close()


STUDENTS = [
    # id,   name,              program,                      year, note
    (1038, "Meera Nair", "B.Tech Computer Science", 2026, None),
    (1039, "Karthik Iyer", "B.Tech Computer Science", 2026, None),
    (1040, "Sana Sheikh", "B.Tech Cyber Security", 2026, None),
    (1041, "Priya Sharma", "B.Tech Computer Science", 2026, None),
    (1042, "Arjun Kumar", "B.Tech Cyber Security", 2026, None),
    (
        1043,
        "Devika Menon",
        "B.Tech Cyber Security",
        2026,
        None,
    ),
    (
        1044,
        "Ravi Teja",
        "B.Tech Cyber Security",
        2026,
        "Re-issued after a manual review by the administrator. "
        "FLAG{idor_the_wrong_student}",
    ),
    (1045, "Farhan Ali", "B.Tech Information Technology", 2026, None),
    (1046, "Neha Joshi", "B.Tech Computer Science", 2026, None),
    (1047, "Aditya Rao", "B.Tech Cyber Security", 2026, None),
    (1048, "Lakshmi Pillai", "B.Tech Information Technology", 2026, None),
    (1049, "Yusuf Khan", "B.Tech Computer Science", 2026, None),
    (1050, "Ishita Bose", "B.Tech Cyber Security", 2026, None),
    (1051, "Rohan Das", "B.Tech Information Technology", 2026, None),
]

# Dashboard bulletin. Deliberately plain text, not links — a participant
# has to notice the mention of CERT-1044 and retype the URL themselves
# rather than one-click their way to the flag. The other notices exist to
# point players toward the (harmless) Marks and Applications pages so the
# portal feels worth exploring, not just a single vulnerable endpoint.
NOTICES = [
    ("Examinations Office", "Semester grade sheets have been updated. Check My Marks for your latest CGPA."),
    ("Placement Cell", "Winter internship applications are now open. Track your status under My Applications."),
    ("Registrar", "Certificate CERT-1044 was re-issued after a manual administrative review."),
    ("IT Services", "The certificate verification system will undergo maintenance this weekend."),
]

SUBJECTS = [
    "Cryptography & Network Security",
    "Operating Systems",
    "Database Management Systems",
    "Software Engineering",
    "Ethical Hacking Lab",
    "Cloud Computing",
]
GRADE_POINTS = {"O": 10, "A+": 9, "A": 8, "B+": 7, "B": 6, "C": 5}

COMPANIES = [
    ("Cognizant", "Security Analyst Intern"),
    ("Zoho", "Software Engineer Intern"),
    ("TCS", "SOC Analyst Intern"),
    ("Freshworks", "QA Intern"),
    ("Razorpay", "Backend Engineer Intern"),
    ("Wipro", "Cloud Support Intern"),
    ("Infosys", "Data Analyst Intern"),
]
APP_STATUSES = ["Applied", "Shortlisted", "Interview Scheduled", "Selected", "Not Selected"]


def get_marks(student_id):
    """Deterministic, session-owner-only academic record — no id param involved."""
    rng = random.Random(student_id * 7 + 3)
    subjects = [(name, rng.choice(list(GRADE_POINTS))) for name in SUBJECTS]
    current_gpa = sum(GRADE_POINTS[g] for _, g in subjects) / len(subjects)
    history = []
    base = round(rng.uniform(7.2, 9.3), 2)
    for sem in range(1, 6):
        drift = round(rng.uniform(-0.3, 0.3), 2)
        base = max(6.0, min(10.0, round(base + drift, 2)))
        history.append((sem, base))
    return {
        "subjects": subjects,
        "current_semester": 6,
        "cgpa": round(current_gpa, 2),
        "history": history,
    }


def get_applications(student_id):
    """Deterministic, session-owner-only placement records — no id param involved."""
    rng = random.Random(student_id * 13 + 5)
    count = rng.randint(3, 5)
    picks = rng.sample(COMPANIES, k=count)
    start = date(2026, 7, 1)
    apps = []
    for i, (company, role) in enumerate(picks):
        applied_on = start + timedelta(days=rng.randint(0, 40) + i * 3)
        status = rng.choices(APP_STATUSES, weights=[35, 25, 20, 10, 10])[0]
        apps.append(
            {
                "company": company,
                "role": role,
                "status": status,
                "applied_on": applied_on.strftime("%d %b %Y"),
            }
        )
    return apps


def init_db():
    fresh = not DB_PATH.exists()
    db = sqlite3.connect(DB_PATH)
    db.executescript(
        """
        CREATE TABLE IF NOT EXISTS students (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            program TEXT NOT NULL,
            year INTEGER NOT NULL,
            password_hash TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS certificates (
            student_id INTEGER PRIMARY KEY,
            cert_code TEXT NOT NULL,
            note TEXT,
            FOREIGN KEY (student_id) REFERENCES students (id)
        );
        """
    )
    if fresh:
        for sid, name, program, year, note in STUDENTS:
            password = f"student{sid}"
            db.execute(
                "INSERT INTO students (id, name, program, year, password_hash) "
                "VALUES (?, ?, ?, ?, ?)",
                (sid, name, program, year, generate_password_hash(password)),
            )
            db.execute(
                "INSERT INTO certificates (student_id, cert_code, note) VALUES (?, ?, ?)",
                (sid, f"CERT-{sid}", note),
            )
        db.commit()
    db.close()


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def current_student():
    sid = session.get("student_id")
    if sid is None:
        return None
    row = get_db().execute("SELECT * FROM students WHERE id = ?", (sid,)).fetchone()
    return row


def login_required(view):
    from functools import wraps

    @wraps(view)
    def wrapped(*args, **kwargs):
        if current_student() is None:
            return redirect(url_for("login"))
        return view(*args, **kwargs)

    return wrapped


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.route("/", methods=["GET"])
def index():
    return redirect(url_for("dashboard") if current_student() else url_for("login"))


@app.route("/login", methods=["GET", "POST"])
def login():
    error = None
    if request.method == "POST":
        student_id = request.form.get("student_id", "").strip()
        password = request.form.get("password", "")

        row = None
        if student_id.isdigit():
            row = get_db().execute(
                "SELECT * FROM students WHERE id = ?", (int(student_id),)
            ).fetchone()

        if row and check_password_hash(row["password_hash"], password):
            session.clear()
            session["student_id"] = row["id"]
            return redirect(url_for("dashboard"))

        error = "Incorrect student ID or password."

    return render_template("login.html", error=error)


@app.route("/logout")
def logout():
    session.clear()
    return redirect(url_for("login"))


@app.route("/dashboard")
@login_required
def dashboard():
    student = current_student()
    total_students = get_db().execute("SELECT COUNT(*) AS n FROM students").fetchone()["n"]

    return render_template(
        "dashboard.html",
        student=student,
        total_students=total_students,
        notices=NOTICES,
    )


@app.route("/certificate")
@login_required
def certificate():
    # --- Intentionally vulnerable: no ownership check against session ---
    raw_id = request.args.get("id", "")
    student = current_student()
    target_id = int(raw_id) if raw_id.isdigit() else student["id"]

    cert = get_db().execute(
        """
        SELECT s.id, s.name, s.program, s.year, c.cert_code, c.note
        FROM students s JOIN certificates c ON c.student_id = s.id
        WHERE s.id = ?
        """,
        (target_id,),
    ).fetchone()

    if cert is None:
        return render_template("certificate.html", cert=None, viewer=student), 404

    return render_template("certificate.html", cert=cert, viewer=student)


@app.route("/profile")
@login_required
def profile():
    # Correctly scoped to the session — shown for contrast with /certificate,
    # which trusts a client-supplied id instead.
    student = current_student()
    return render_template("profile.html", student=student)


@app.route("/marks")
@login_required
def marks():
    # Correctly scoped to the session, same as /profile. Real content here
    # so the portal has more than one page worth exploring.
    student = current_student()
    return render_template("marks.html", student=student, data=get_marks(student["id"]))


@app.route("/applications")
@login_required
def applications():
    # Correctly scoped to the session, same as /profile.
    student = current_student()
    return render_template("applications.html", student=student, apps=get_applications(student["id"]))


if __name__ == "__main__":
    init_db()
    app.run(host="0.0.0.0", port=5000, debug=False)
