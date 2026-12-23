import os, re, secrets, sqlite3, time
from collections import defaultdict
from datetime import timedelta
from functools import wraps

from flask import (Flask, abort, flash, g, jsonify, redirect, render_template,
                   request, session, url_for)
from werkzeug.security import check_password_hash, generate_password_hash

from init_db import DB_PATH, init_db

IS_PROD = bool(os.environ.get("RENDER"))
app = Flask(__name__)
app.config.update(
    SECRET_KEY=os.environ.get("SECRET_KEY") or ("dev-" + secrets.token_hex(16) if not IS_PROD else secrets.token_hex(32)),
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=IS_PROD,
    PERMANENT_SESSION_LIFETIME=timedelta(hours=8),
    MAX_CONTENT_LENGTH=64 * 1024,
)

SCOPES = ("finance", "direction", "admin")
SCOPE_LABELS = {"finance": "Finance", "direction": "Direction", "admin": "Administrateur"}
USERNAME_RE = re.compile(r"^[A-Za-z0-9_.-]{3,30}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

init_db()

# ---------------------------------------------------------------- base de donnees
def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON")
    return g.db


@app.teardown_appcontext
def close_db(_):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def q(sql, args=(), one=False):
    cur = get_db().execute(sql, args)
    rows = cur.fetchall()
    return (rows[0] if rows else None) if one else rows


def run(sql, args=()):
    db = get_db()
    cur = db.execute(sql, args)
    db.commit()
    return cur


# ---------------------------------------------------------------- securite
_attempts = defaultdict(list)


def too_many(key, limit=8, window=600):
    now = time.time()
    _attempts[key] = [t for t in _attempts[key] if now - t < window]
    return len(_attempts[key]) >= limit


def hit(key):
    _attempts[key].append(time.time())


def csrf_token():
    if "csrf" not in session:
        session["csrf"] = secrets.token_hex(16)
    return session["csrf"]


app.jinja_env.globals["csrf_token"] = csrf_token


@app.before_request
def load_user():
    g.user, g.perms = None, set()
    uid = session.get("uid")
    if uid:
        u = q("SELECT * FROM users WHERE id=? AND is_active=1", (uid,), one=True)
        if u:
            g.user = u
            g.perms = {r["scope"] for r in q(
                "SELECT c.scope FROM user_permissions p JOIN auth_codes c ON c.id=p.auth_code_id WHERE p.user_id=?", (uid,))}
        else:
            session.clear()
    if request.method == "POST":
        sent = request.form.get("csrf_token") or request.headers.get("X-CSRF-Token")
        if not sent or not secrets.compare_digest(sent, session.get("csrf", "")):
            if request.path.startswith("/api/"):
                return jsonify(error="Jeton de securite invalide."), 400
            abort(400)


@app.after_request
def headers(resp):
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["X-Frame-Options"] = "DENY"
    resp.headers["Referrer-Policy"] = "same-origin"
    resp.headers["Content-Security-Policy"] = "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'"
    if request.endpoint != "static":
        resp.headers["Cache-Control"] = "no-store"
    return resp


@app.context_processor
def inject():
    return dict(user=g.user, perms=g.perms, SCOPE_LABELS=SCOPE_LABELS)


def login_required(f):
    @wraps(f)
    def w(*a, **k):
        if not g.user:
            if request.path.startswith("/api/"):
                return jsonify(error="Connexion requise."), 401
            flash("Veuillez vous connecter.", "error")
            return redirect(url_for("login", next=request.path))
        return f(*a, **k)
    return w


def perm_required(scope):
    def deco(f):
        @wraps(f)
        @login_required
        def w(*a, **k):
            if scope not in g.perms:
                abort(403)
            return f(*a, **k)
        return w
    return deco


def verify_code(scope, code):
    row = q("SELECT code_hash FROM auth_codes WHERE scope=?", (scope,), one=True)
    return bool(row and code and check_password_hash(row["code_hash"], code.strip()))


def grant(user_id, scope):
    run("INSERT OR IGNORE INTO user_permissions (user_id, auth_code_id) SELECT ?, id FROM auth_codes WHERE scope=?", (user_id, scope))


def valid_password(p):
    return len(p) >= 8 and re.search(r"[A-Za-z]", p) and re.search(r"\d", p)


# ---------------------------------------------------------------- pages publiques
@app.route("/")
def index():
    latest = posts_query(limit=3)
    stats = dict(
        users=q("SELECT COUNT(*) c FROM users", one=True)["c"],
        posts=q("SELECT COUNT(*) c FROM posts", one=True)["c"],
    )
    return render_template("index.html", latest=latest, stats=stats)


@app.route("/healthz")
def healthz():
    return "ok"


@app.route("/register", methods=["GET", "POST"])
def register():
    if g.user:
        return redirect(url_for("posts"))
    if request.method == "POST":
        f = request.form
        full_name = f.get("full_name", "").strip()
        username = f.get("username", "").strip()
        email = f.get("email", "").strip().lower()
        pw, pw2 = f.get("password", ""), f.get("password2", "")
        scope, code = f.get("scope", ""), f.get("code", "").strip()
        errors = []
        if not 2 <= len(full_name) <= 80:
            errors.append("Le nom complet doit contenir 2 a 80 caracteres.")
        if not USERNAME_RE.match(username):
            errors.append("Nom d'utilisateur : 3 a 30 caracteres (lettres, chiffres, . _ -).")
        if not EMAIL_RE.match(email) or len(email) > 120:
            errors.append("Adresse e-mail invalide.")
        if not valid_password(pw):
            errors.append("Mot de passe : 8 caracteres minimum avec au moins une lettre et un chiffre.")
        if pw != pw2:
            errors.append("Les mots de passe ne correspondent pas.")
        if code and scope not in SCOPES:
            errors.append("Type de code invalide.")
        if q("SELECT 1 FROM users WHERE username=? OR email=?", (username, email), one=True):
            errors.append("Ce nom d'utilisateur ou cet e-mail est deja utilise.")
        ip = request.remote_addr
        if code and not errors:
            if too_many("code:" + str(ip)):
                errors.append("Trop de tentatives. Reessayez plus tard.")
            elif not verify_code(scope, code):
                hit("code:" + str(ip))
                errors.append("Code d'autorisation incorrect.")
        if errors:
            for e in errors:
                flash(e, "error")
            return render_template("register.html", form=f), 400
        uid = run("INSERT INTO users (username,email,password_hash,full_name) VALUES (?,?,?,?)",
                  (username, email, generate_password_hash(pw), full_name)).lastrowid
        if code:
            grant(uid, scope)
        flash("Compte cree. Vous pouvez vous connecter.", "success")
        return redirect(url_for("login"))
    return render_template("register.html", form={})


@app.route("/login", methods=["GET", "POST"])
def login():
    if g.user:
        return redirect(url_for("posts"))
    if request.method == "POST":
        ident = request.form.get("identifier", "").strip()
        pw = request.form.get("password", "")
        key = "login:" + str(request.remote_addr)
        if too_many(key):
            flash("Trop de tentatives. Reessayez dans quelques minutes.", "error")
            return render_template("login.html"), 429
        u = q("SELECT * FROM users WHERE (username=? OR email=?) AND is_active=1", (ident, ident.lower()), one=True)
        if u and check_password_hash(u["password_hash"], pw):
            session.clear()
            session.permanent = True
            session["uid"] = u["id"]
            nxt = request.args.get("next", "")
            return redirect(nxt if nxt.startswith("/") and not nxt.startswith("//") else url_for("posts"))
        hit(key)
        flash("Identifiants incorrects.", "error")
        return render_template("login.html"), 401
    return render_template("login.html")


@app.route("/logout", methods=["POST"])
def logout():
    session.clear()
    flash("Vous etes deconnecte.", "success")
    return redirect(url_for("index"))


# ---------------------------------------------------------------- publications
def posts_query(slug=None, limit=50, post_id=None):
    uid = g.user["id"] if g.user else 0
    sql = """SELECT p.id, p.title, p.content, p.created_at, p.author_id, s.slug, s.name AS service_name,
                    u.full_name AS author,
                    (SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id) AS likes,
                    (SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id) AS comments,
                    EXISTS(SELECT 1 FROM likes l WHERE l.post_id=p.id AND l.user_id=?) AS liked
             FROM posts p JOIN services s ON s.id=p.service_id JOIN users u ON u.id=p.author_id WHERE 1=1"""
    args = [uid]
    if slug:
        sql += " AND s.slug=?"
        args.append(slug)
    if post_id:
        sql += " AND p.id=?"
        args.append(post_id)
    sql += " ORDER BY p.created_at DESC, p.id DESC LIMIT ?"
    args.append(limit)
    return q(sql, args)


@app.route("/posts")
@login_required
def posts():
    slug = request.args.get("service")
    if slug not in ("finance", "direction"):
        slug = None
    return render_template("posts.html", posts=posts_query(slug), current=slug)


def service_page(slug):
    svc = q("SELECT * FROM services WHERE slug=?", (slug,), one=True)
    return render_template("service.html", svc=svc, posts=posts_query(slug), can_publish=slug in g.perms)


@app.route("/finance")
@login_required
def finance():
    return service_page("finance")


@app.route("/direction")
@login_required
def direction():
    return service_page("direction")


@app.route("/publish/<slug>", methods=["POST"])
@login_required
def publish(slug):
    if slug not in ("finance", "direction"):
        abort(404)
    if slug not in g.perms:
        abort(403)
    title = request.form.get("title", "").strip()
    content = request.form.get("content", "").strip()
    if not 3 <= len(title) <= 150 or not 10 <= len(content) <= 5000:
        flash("Titre (3-150 caracteres) et contenu (10-5000 caracteres) obligatoires.", "error")
    else:
        run("INSERT INTO posts (service_id, author_id, title, content) SELECT id, ?, ?, ? FROM services WHERE slug=?",
            (g.user["id"], title, content, slug))
        flash("Publication ajoutee.", "success")
    return redirect(url_for(slug))


@app.route("/post/<int:pid>")
@login_required
def post_detail(pid):
    rows = posts_query(post_id=pid)
    if not rows:
        abort(404)
    comments = q("""SELECT c.id, c.content, c.created_at, c.user_id, u.full_name FROM comments c
                    JOIN users u ON u.id=c.user_id WHERE c.post_id=? ORDER BY c.created_at, c.id""", (pid,))
    return render_template("post.html", post=rows[0], comments=comments)


@app.route("/post/<int:pid>/delete", methods=["POST"])
@login_required
def delete_post(pid):
    p = q("SELECT p.*, s.slug FROM posts p JOIN services s ON s.id=p.service_id WHERE p.id=?", (pid,), one=True)
    if not p:
        abort(404)
    if not ("admin" in g.perms or (p["author_id"] == g.user["id"] and p["slug"] in g.perms)):
        abort(403)
    run("DELETE FROM posts WHERE id=?", (pid,))
    flash("Publication supprimee.", "success")
    return redirect(request.form.get("back") if request.form.get("back", "").startswith("/") and not request.form.get("back", "").startswith("//") else url_for("posts"))


# ---------------------------------------------------------------- interactions (JSON)
@app.route("/api/posts/<int:pid>/like", methods=["POST"])
@login_required
def api_like(pid):
    if not q("SELECT 1 FROM posts WHERE id=?", (pid,), one=True):
        return jsonify(error="Publication introuvable."), 404
    uid = g.user["id"]
    if q("SELECT 1 FROM likes WHERE post_id=? AND user_id=?", (pid, uid), one=True):
        run("DELETE FROM likes WHERE post_id=? AND user_id=?", (pid, uid))
        liked = False
    else:
        run("INSERT INTO likes (post_id, user_id) VALUES (?,?)", (pid, uid))
        liked = True
    n = q("SELECT COUNT(*) c FROM likes WHERE post_id=?", (pid,), one=True)["c"]
    return jsonify(liked=liked, count=n)


@app.route("/api/posts/<int:pid>/comments", methods=["POST"])
@login_required
def api_comment(pid):
    if not q("SELECT 1 FROM posts WHERE id=?", (pid,), one=True):
        return jsonify(error="Publication introuvable."), 404
    data = request.get_json(silent=True) or request.form
    content = (data.get("content") or "").strip()
    if not 1 <= len(content) <= 1000:
        return jsonify(error="Le commentaire doit contenir 1 a 1000 caracteres."), 400
    cid = run("INSERT INTO comments (post_id, user_id, content) VALUES (?,?,?)", (pid, g.user["id"], content)).lastrowid
    row = q("SELECT created_at FROM comments WHERE id=?", (cid,), one=True)
    n = q("SELECT COUNT(*) c FROM comments WHERE post_id=?", (pid,), one=True)["c"]
    return jsonify(id=cid, content=content, author=g.user["full_name"], created_at=row["created_at"][:16], count=n)


@app.route("/api/comments/<int:cid>/delete", methods=["POST"])
@login_required
def api_comment_delete(cid):
    c = q("SELECT * FROM comments WHERE id=?", (cid,), one=True)
    if not c:
        return jsonify(error="Commentaire introuvable."), 404
    if c["user_id"] != g.user["id"] and "admin" not in g.perms:
        return jsonify(error="Action non autorisee."), 403
    run("DELETE FROM comments WHERE id=?", (cid,))
    n = q("SELECT COUNT(*) c FROM comments WHERE post_id=?", (c["post_id"],), one=True)["c"]
    return jsonify(ok=True, count=n)


# ---------------------------------------------------------------- profil
@app.route("/profile")
@login_required
def profile():
    return render_template("profile.html")


@app.route("/profile/activate", methods=["POST"])
@login_required
def activate_code():
    scope, code = request.form.get("scope", ""), request.form.get("code", "").strip()
    key = "code:" + str(request.remote_addr)
    if scope not in SCOPES:
        flash("Type de code invalide.", "error")
    elif too_many(key):
        flash("Trop de tentatives. Reessayez plus tard.", "error")
    elif verify_code(scope, code):
        grant(g.user["id"], scope)
        flash(f"Autorisation {SCOPE_LABELS[scope]} activee.", "success")
    else:
        hit(key)
        flash("Code d'autorisation incorrect.", "error")
    return redirect(url_for("profile"))


@app.route("/profile/password", methods=["POST"])
@login_required
def change_password():
    old, new, new2 = (request.form.get(k, "") for k in ("old", "new", "new2"))
    if not check_password_hash(g.user["password_hash"], old):
        flash("Ancien mot de passe incorrect.", "error")
    elif not valid_password(new) or new != new2:
        flash("Nouveau mot de passe invalide ou non confirme (8 caracteres, lettre et chiffre).", "error")
    else:
        run("UPDATE users SET password_hash=? WHERE id=?", (generate_password_hash(new), g.user["id"]))
        flash("Mot de passe modifie.", "success")
    return redirect(url_for("profile"))


# ---------------------------------------------------------------- administration
@app.route("/admin")
@perm_required("admin")
def admin():
    users = q("""SELECT u.*, (SELECT group_concat(c.scope) FROM user_permissions p JOIN auth_codes c ON c.id=p.auth_code_id
                 WHERE p.user_id=u.id) AS scopes FROM users u ORDER BY u.created_at DESC""")
    users = [dict(u, scopes=(u["scopes"] or "").split(",") if u["scopes"] else []) for u in users]
    stats = dict(
        users=len(users),
        finance=q("SELECT COUNT(*) c FROM posts p JOIN services s ON s.id=p.service_id WHERE s.slug='finance'", one=True)["c"],
        direction=q("SELECT COUNT(*) c FROM posts p JOIN services s ON s.id=p.service_id WHERE s.slug='direction'", one=True)["c"],
        comments=q("SELECT COUNT(*) c FROM comments", one=True)["c"],
        likes=q("SELECT COUNT(*) c FROM likes", one=True)["c"],
    )
    codes = q("SELECT scope, updated_at FROM auth_codes ORDER BY id")
    return render_template("admin.html", users=users, stats=stats, codes=codes, posts=posts_query(limit=15), scopes=SCOPES)


@app.route("/admin/codes", methods=["POST"])
@perm_required("admin")
def admin_codes():
    scope, new = request.form.get("scope", ""), request.form.get("new_code", "").strip()
    if scope not in SCOPES:
        abort(400)
    if len(new) < 6 or len(new) > 64:
        flash("Le code doit contenir 6 a 64 caracteres.", "error")
    else:
        run("UPDATE auth_codes SET code_hash=?, updated_at=datetime('now'), updated_by=? WHERE scope=?",
            (generate_password_hash(new), g.user["id"], scope))
        flash(f"Code {SCOPE_LABELS[scope]} mis a jour.", "success")
    return redirect(url_for("admin"))


@app.route("/admin/users/<int:uid>/permission", methods=["POST"])
@perm_required("admin")
def admin_permission(uid):
    scope, action = request.form.get("scope", ""), request.form.get("action", "")
    if scope not in SCOPES or action not in ("grant", "revoke") or not q("SELECT 1 FROM users WHERE id=?", (uid,), one=True):
        abort(400)
    if uid == g.user["id"] and scope == "admin" and action == "revoke":
        flash("Vous ne pouvez pas retirer votre propre acces administrateur.", "error")
    elif action == "grant":
        grant(uid, scope)
        flash("Autorisation accordee.", "success")
    else:
        run("DELETE FROM user_permissions WHERE user_id=? AND auth_code_id=(SELECT id FROM auth_codes WHERE scope=?)", (uid, scope))
        flash("Autorisation retiree.", "success")
    return redirect(url_for("admin"))


@app.route("/admin/users/<int:uid>/toggle", methods=["POST"])
@perm_required("admin")
def admin_toggle(uid):
    if uid == g.user["id"]:
        flash("Vous ne pouvez pas desactiver votre propre compte.", "error")
    else:
        run("UPDATE users SET is_active = 1 - is_active WHERE id=?", (uid,))
        flash("Statut du compte modifie.", "success")
    return redirect(url_for("admin"))


@app.errorhandler(400)
@app.errorhandler(403)
@app.errorhandler(404)
@app.errorhandler(429)
def err(e):
    return render_template("error.html", code=e.code, message=e.description if e.code != 404 else "Page introuvable."), e.code


if __name__ == "__main__":
    app.run(debug=True)
