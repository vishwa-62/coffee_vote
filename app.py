import os
import sqlite3
from pathlib import Path

from flask import Flask, current_app, g, jsonify, render_template


BASE_DIR = Path(__file__).resolve().parent
DATABASE = Path(
    os.environ.get("COFFEE_DATABASE", str(BASE_DIR / "instance" / "coffee_votes.db"))
)
SQLITE_TIMEOUT_SECONDS = 15

COFFEES = (
    {
        "id": 1,
        "name": "Espresso",
        "description": "Bold, concentrated, and beautifully uncomplicated.",
        "image": "espresso.jpg",
        "note": "The original pick-me-up",
    },
    {
        "id": 2,
        "name": "Cappuccino",
        "description": "Rich espresso softened with silky steamed milk.",
        "image": "cappuccino.jpg",
        "note": "A little cloud of comfort",
    },
    {
        "id": 3,
        "name": "Latte",
        "description": "Smooth espresso and milk, made for slow mornings.",
        "image": "latte.jpg",
        "note": "Your everyday favourite",
    },
    {
        "id": 4,
        "name": "Americano",
        "description": "Espresso opened up with hot water. Clean and bright.",
        "image": "americano.jpg",
        "note": "Simple, never ordinary",
    },
    {
        "id": 5,
        "name": "Mocha",
        "description": "A decadent meeting of espresso and dark chocolate.",
        "image": "mocha.jpg",
        "note": "A chocolate lover's cup",
    },
    {
        "id": 6,
        "name": "Macchiato",
        "description": "A little dash of milk, a whole lot of character.",
        "image": "macchiato.jpg",
        "note": "Espresso with an edge",
    },
)
COFFEE_BY_ID = {coffee["id"]: coffee for coffee in COFFEES}


def create_app(test_config=None):
    app = Flask(__name__)
    app.config.from_mapping(DATABASE=str(DATABASE))
    if test_config:
        app.config.update(test_config)
    init_db(app.config["DATABASE"])

    @app.teardown_appcontext
    def close_db(_error=None):
        connection = g.pop("db", None)
        if connection is not None:
            connection.close()

    @app.get("/")
    def index():
        return render_template("index.html")

    @app.get("/items")
    def list_items():
        rows = get_db().execute(
            "SELECT id, name, votes FROM items ORDER BY votes DESC, id ASC"
        ).fetchall()
        return jsonify([serialize_item(row) for row in rows])

    @app.post("/items/<int:item_id>/vote")
    def vote(item_id):
        connection = get_db()
        connection.execute("BEGIN IMMEDIATE")
        try:
            cursor = connection.execute(
                "UPDATE items SET votes = votes + 1 WHERE id = ?", (item_id,)
            )
            if cursor.rowcount == 0:
                connection.rollback()
                return jsonify({"error": "Coffee item not found."}), 404
            row = connection.execute(
                "SELECT id, name, votes FROM items WHERE id = ?", (item_id,)
            ).fetchone()
            connection.commit()
        except sqlite3.Error:
            connection.rollback()
            raise
        return jsonify(serialize_item(row))

    return app


def connect_db(database_path):
    connection = sqlite3.connect(
        database_path, timeout=SQLITE_TIMEOUT_SECONDS, check_same_thread=False
    )
    connection.row_factory = sqlite3.Row
    return connection


def get_db():
    if "db" not in g:
        g.db = connect_db(current_app.config["DATABASE"])
    return g.db


def init_db(database_path):
    Path(database_path).parent.mkdir(parents=True, exist_ok=True)
    connection = connect_db(database_path)
    try:
        connection.execute("PRAGMA journal_mode = WAL")
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                votes INTEGER NOT NULL DEFAULT 0
            )
            """
        )
        connection.executemany(
            "INSERT OR IGNORE INTO items (id, name) VALUES (?, ?)",
            [(coffee["id"], coffee["name"]) for coffee in COFFEES],
        )
        connection.commit()
    finally:
        connection.close()


def serialize_item(row):
    coffee = COFFEE_BY_ID[row["id"]]
    return {
        "id": row["id"],
        "name": row["name"],
        "votes": row["votes"],
        "description": coffee["description"],
        "image": coffee["image"],
        "note": coffee["note"],
    }


app = create_app()


if __name__ == "__main__":
    app.run(debug=os.environ.get("FLASK_DEBUG") == "1")
