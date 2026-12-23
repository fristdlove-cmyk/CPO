"""Cree jjr.db, les services et les codes d'autorisation initiaux."""
import os, secrets, sqlite3
from werkzeug.security import generate_password_hash

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
DB_PATH = os.environ.get("DATABASE_PATH") or os.path.join(BASE_DIR, "jjr.db")

SERVICES = [
    ("finance", "Finance", "Frais scolaires, echeances de paiement et informations financieres."),
    ("direction", "Direction", "Communications officielles, calendrier et decisions de la direction."),
]


def init_db(path=DB_PATH):
    folder = os.path.dirname(path)
    if folder:
        os.makedirs(folder, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.execute("PRAGMA foreign_keys = ON")
    with open(os.path.join(BASE_DIR, "schema.sql"), encoding="utf-8") as f:
        conn.executescript(f.read())
    for slug, name, desc in SERVICES:
        conn.execute("INSERT OR IGNORE INTO services (slug, name, description) VALUES (?,?,?)", (slug, name, desc))
    for scope in ("finance", "direction", "admin"):
        if conn.execute("SELECT 1 FROM auth_codes WHERE scope=?", (scope,)).fetchone():
            continue
        code = os.environ.get(scope.upper() + "_CODE")
        generated = not code
        if generated:
            code = secrets.token_urlsafe(9)
        conn.execute("INSERT INTO auth_codes (scope, code_hash) VALUES (?,?)", (scope, generate_password_hash(code)))
        if generated:
            print(f"[INIT] Code {scope} genere (a noter, affiche une seule fois) : {code}")
    conn.commit()
    conn.close()


if __name__ == "__main__":
    init_db()
    print("Base de donnees prete :", DB_PATH)
