import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from app import COFFEES, create_app


class CoffeeVoteTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.database = str(Path(self.temp_dir.name) / "test_votes.db")
        self.app = create_app(
            {"TESTING": True, "DATABASE": self.database}
        )
        self.client = self.app.test_client()

    def tearDown(self):
        self.temp_dir.cleanup()

    def read_votes(self, item_id):
        connection = sqlite3.connect(self.database)
        try:
            row = connection.execute(
                "SELECT votes FROM items WHERE id = ?", (item_id,)
            ).fetchone()
            return row[0]
        finally:
            connection.close()

    def test_initial_menu_and_homepage(self):
        response = self.client.get("/items")
        self.assertEqual(response.status_code, 200)
        items = response.get_json()
        self.assertEqual([item["name"] for item in items], [coffee["name"] for coffee in COFFEES])
        self.assertTrue(all(item["votes"] == 0 for item in items))
        page = self.client.get("/")
        self.assertEqual(page.status_code, 200)
        self.assertIn(b'id="coffee-grid"', page.data)
        for coffee in COFFEES:
            self.assertIn(coffee["name"], [item["name"] for item in items])

    def test_github_pages_entrypoint_is_static_and_includes_demo_data(self):
        project_dir = Path(__file__).resolve().parents[1]
        page = (project_dir / "index.html").read_text(encoding="utf-8")
        self.assertIn('data-static-demo="true"', page)
        self.assertIn('src="./static/js/script.js"', page)
        self.assertNotIn("{{ url_for", page)
        for coffee in COFFEES:
            self.assertIn(coffee["name"], page)

    def test_vote_increments_exactly_once_and_returns_current_item(self):
        response = self.client.post("/items/3/vote")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["votes"], 1)
        self.assertEqual(self.read_votes(3), 1)
        second_response = self.client.post("/items/3/vote")
        self.assertEqual(second_response.get_json()["votes"], 2)
        self.assertEqual(self.read_votes(3), 2)

    def test_unknown_item_returns_json_404(self):
        response = self.client.post("/items/999/vote")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.get_json(), {"error": "Coffee item not found."})

    def test_concurrent_votes_are_all_persisted(self):
        request_count = 100

        def cast_vote(_):
            with self.app.test_client() as client:
                return client.post("/items/1/vote").status_code

        with ThreadPoolExecutor(max_workers=20) as executor:
            statuses = list(executor.map(cast_vote, range(request_count)))
        self.assertEqual(statuses, [200] * request_count)
        self.assertEqual(self.read_votes(1), request_count)

    def test_votes_survive_app_restart_and_reinitialization(self):
        self.client.post("/items/5/vote")
        self.client.post("/items/5/vote")
        restarted_app = create_app({"TESTING": True, "DATABASE": self.database})
        with restarted_app.test_client() as client:
            response = client.get("/items")
        mocha = next(item for item in response.get_json() if item["id"] == 5)
        self.assertEqual(mocha["votes"], 2)
        self.assertEqual(len(response.get_json()), 6)

    def test_menu_is_sorted_by_vote_count_descending(self):
        self.client.post("/items/2/vote")
        self.client.post("/items/4/vote")
        self.client.post("/items/4/vote")
        items = self.client.get("/items").get_json()
        self.assertEqual([item["id"] for item in items[:3]], [4, 2, 1])
        self.assertEqual(
            [item["votes"] for item in items],
            sorted((item["votes"] for item in items), reverse=True),
        )


if __name__ == "__main__":
    unittest.main(verbosity=2)
