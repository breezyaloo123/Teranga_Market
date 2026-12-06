
#!/usr/bin/env python3
"""
Le mot de passe est récupéré via SEED_PASSWORD ou demandé au clavier.
Il est transformé en empreinte bcrypt avant son stockage.


"""

import getpass
import os
import sys

import bcrypt
import pg8000


# (email, rôle)
USERS = [
    ("admin@market.test", "admin"),
    ("catalog@market.test", "catalog_manager"),
    ("analyst@market.test", "analyst"),
    ("logistics@market.test", "logistics"),
    ("svc-orders@market.test", "service_account"),
]
#oumy_admin


def main() -> int:
    seed_password = os.environ.get("SEED_PASSWORD") or getpass.getpass(
        "Mot de passe à donner aux comptes de démonstration : "
    )

    if len(seed_password) < 8:
        print("Choisis un mot de passe d'au moins 8 caractères.")
        return 1

    db_password = os.environ.get("DB_PASSWORD") or getpass.getpass(
        "Mot de passe market_admin : "
    )

    conn = None
    cur = None

    try:
        # Connexion PostgreSQL avec pg8000 (driver Python pur)
        conn = pg8000.connect(
            host=os.environ.get("DB_HOST", "localhost"),
            port=int(os.environ.get("DB_PORT", "5432")),
            database=os.environ.get("DB_NAME", "ecommerce_db"),
            user=os.environ.get("DB_USER", "market_admin"),
            password=db_password,
        )

        cur = conn.cursor()

        for email, role in USERS:
            # Génération d'une empreinte bcrypt unique par utilisateur
            pw_hash = bcrypt.hashpw(
                seed_password.encode("utf-8"),
                bcrypt.gensalt(rounds=12),
            ).decode("utf-8")

            # Rejouable : si l'utilisateur existe, son empreinte est mise à jour
            cur.execute(
                """
                INSERT INTO auth.users (email, password_hash)
                VALUES (%s, %s)
                ON CONFLICT (email)
                DO UPDATE SET password_hash = EXCLUDED.password_hash
                RETURNING user_id
                """,
                (email, pw_hash),
            )

            user_id = cur.fetchone()[0]

            # Attribution du rôle sans doublon
            cur.execute(
                """
                INSERT INTO auth.user_roles (user_id, role_name)
                VALUES (%s, %s)
                ON CONFLICT DO NOTHING
                """,
                (user_id, role),
            )

            print(f"  [OK] {email:<26} rôle : {role}")

        # Valide les modifications en base
        conn.commit()

        print(
            "\nTerminé. Les empreintes sont dans auth.users ; "
            "le mot de passe n'est pas stocké en clair."
        )

        return 0

    except Exception as e:
        if conn:
            conn.rollback()

        print(f"\n[ERREUR] {e}")
        return 1

    finally:
        if cur:
            cur.close()

        if conn:
            conn.close()


if __name__ == "__main__":
    sys.exit(main())
