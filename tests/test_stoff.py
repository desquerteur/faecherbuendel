"""Lesson material (Stoff) and Obsidian vault access: subjects, colours, lessons, traversal guards."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pipeline"))
import test_local as base
import stoff

app = base.app


def make_stoff(root: Path):
    (root / "_tools").mkdir(parents=True)
    (root / "_tools" / "faecher.json").write_text(json.dumps({"faecher": [
        {"name": "Mathe", "kuerzel": "AM", "titel": "Angewandte Mathematik", "farbe": "#1E88E5", "emoji": "📐"},
        {"name": "Englisch", "kuerzel": "E", "titel": "Englisch", "farbe": "#E53935", "emoji": "🇬🇧"},
        {"name": "Kaputt", "farbe": "not-a-colour"}]}), encoding="utf-8")
    lesson = root / "Mathe" / "2026-12-01"
    lesson.mkdir(parents=True)
    (lesson / "zusammenfassung.md").write_text("# 2026-12-01 Mathe – Gewichtetes Mittel\n\n## Worum ging es?\nFormel $\\bar v = \\frac{s}{t}$.", encoding="utf-8")
    (lesson / "themen.json").write_text(json.dumps([
        {"titel": "Gewichtetes Mittel", "erklaerung": "Jede Geschwindigkeit zählt mit ihrer Zeit.", "beispiel": "15 km/h", "karten": ["abc-001", 2]},
        {"kein": "titel"}]), encoding="utf-8")
    (lesson / "fragen.md").write_text("- Bis wann ist die Hausübung fällig?\n- [ ] Zweite Frage #frage\n", encoding="utf-8")
    (lesson / "quiz.md").write_text("1. Aufgabe\n> [!success]- Lösung\n> 15 km/h", encoding="utf-8")
    (lesson / "transcript.md").write_text("[00:00] Guten Morgen.", encoding="utf-8")
    (root / "Mathe" / "material").mkdir()           # not a lesson folder
    (root / "_work" / "x").mkdir(parents=True)      # tooling, skipped
    (root / "Chemie" / "2026-11-20").mkdir(parents=True)
    (root / "Chemie" / "2026-11-20" / "zusammenfassung.md").write_text("# Unbekanntes Fach", encoding="utf-8")


def make_vault(root: Path):
    (root / ".obsidian").mkdir(parents=True)
    (root / ".obsidian" / "app.json").write_text("{}", encoding="utf-8")
    sub = root / "Fächer" / "Mathe"
    sub.mkdir(parents=True)
    (sub / "Mathe.md").write_text("---\ntyp: uebersicht\nfach: Mathe\ntags: [uebersicht, fach/mathe]\nthemen:\n  - Mittel\n---\n\n# Mathe\n\n[[2026-12-01 Mathe – Gewichtetes Mittel|Stunde]] und ![[bild.png]]", encoding="utf-8")
    (sub / "Stunden").mkdir()
    (sub / "Stunden" / "2026-12-01 Mathe – Gewichtetes Mittel.md").write_text("# Stunde\n\nText", encoding="utf-8")
    (sub / "bild.png").write_bytes(b"\x89PNG\r\n\x1a\n" + b"\x00" * 16)
    (root / "secret.txt").write_text("not served", encoding="utf-8")
    (root / "00 Start.md").write_text("# Start", encoding="utf-8")


class StoffTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        make_stoff(self.root / "lernen")
        make_vault(self.root / "vault")
        self.env = patch.dict(stoff.os.environ, {"FB_STOFF_DIR": str(self.root / "lernen"), "FB_VAULT_DIR": str(self.root / "vault")})
        self.env.start()

    def tearDown(self):
        self.env.stop()
        self.temp.cleanup()

    def test_subjects_and_colours_from_faecher_json(self):
        subjects = stoff.faecher()
        self.assertEqual([s["name"] for s in subjects], ["Mathe", "Englisch", "Kaputt"])
        self.assertEqual(subjects[0]["farbe"], "#1E88E5")
        self.assertEqual(subjects[2]["farbe"], "#2f5d8a", "invalid colour falls back")
        self.assertEqual(subjects[0]["id"], stoff.subject_id("Mathe"))
        self.assertEqual(stoff.match_subject("am", subjects)["name"], "Mathe")
        self.assertIsNone(stoff.match_subject("Chemie", subjects))

    def test_defaults_without_faecher_json(self):
        with patch.dict(stoff.os.environ, {"FB_STOFF_DIR": str(self.root / "missing")}):
            names = [s["name"] for s in stoff.faecher()]
            self.assertEqual(stoff.lessons(), [])
        self.assertIn("Mathe", names)
        self.assertIn("Werkstätte", names)

    def test_lessons_topics_and_questions(self):
        faecher = stoff.lessons()
        by_name = {f["name"]: f for f in faecher}
        self.assertEqual(set(by_name), {"Mathe", "Chemie"})
        mathe = by_name["Mathe"]
        self.assertEqual(mathe["id"], stoff.subject_id("Mathe"))
        stunde = mathe["stunden"][0]
        self.assertEqual(stunde["datum"], "2026-12-01")
        self.assertEqual(stunde["titel"], "Gewichtetes Mittel")
        self.assertEqual([t["titel"] for t in stunde["themen"]], ["Gewichtetes Mittel"])
        self.assertEqual(stunde["themen"][0]["karten"], ["abc-001", "2"])
        self.assertEqual(stunde["fragen"], ["Bis wann ist die Hausübung fällig?", "Zweite Frage #frage"])
        self.assertIn("Lösung", stunde["uebungen"])
        self.assertTrue(stunde["transkript"])
        self.assertEqual(stoff.transcript("Mathe", "2026-12-01"), "[00:00] Guten Morgen.")
        for fach, ordner in (("../vault", "2026-12-01"), ("Mathe", "../../vault/00 Start"), (".", "2026-12-01"), ("Mathe", "material")):
            with self.assertRaises(ValueError):
                stoff.transcript(fach, ordner)

    def test_vault_tree_note_raw_and_links(self):
        tree = stoff.vault_tree()
        self.assertTrue(tree["available"])
        names = [n["name"] for n in tree["tree"]]
        self.assertIn("Fächer", names)
        self.assertIn("00 Start.md", names)
        self.assertNotIn(".obsidian", names)
        self.assertNotIn("secret.txt", names)
        self.assertEqual(tree["index"]["2026-12-01 mathe – gewichtetes mittel"], "Fächer/Mathe/Stunden/2026-12-01 Mathe – Gewichtetes Mittel.md")
        self.assertEqual(tree["index"]["bild.png"], "Fächer/Mathe/bild.png")
        note = stoff.vault_note("Fächer/Mathe/Mathe.md")
        self.assertEqual(note["frontmatter"]["tags"], ["uebersicht", "fach/mathe"])
        self.assertEqual(note["frontmatter"]["themen"], ["Mittel"])
        self.assertTrue(note["markdown"].startswith("# Mathe"))
        self.assertEqual(note["ordner"], "Fächer/Mathe")
        self.assertEqual(stoff.obsidian_uri("Fächer/Mathe/Mathe.md"), "obsidian://open?vault=vault&file=F%C3%A4cher/Mathe/Mathe")
        data, mime = stoff.vault_raw("Fächer/Mathe/bild.png")
        self.assertEqual(mime, "image/png")
        self.assertTrue(data.startswith(b"\x89PNG"))

    def test_vault_traversal_and_hidden_paths_rejected(self):
        for bad in ("../lernen/Mathe/2026-12-01/zusammenfassung.md", "/etc/passwd", "C:/Windows/win.ini", ".obsidian/app.json",
                    "Fächer/../../lernen/_tools/faecher.json", "Fächer\\Mathe\\Mathe.md", "secret.txt", "Fächer/Mathe", "nichts.md"):
            with self.assertRaises(ValueError, msg=bad):
                stoff.vault_note(bad)
        with self.assertRaises(ValueError):
            stoff.vault_raw("Fächer/Mathe/Mathe.md")
        with self.assertRaises(ValueError):
            stoff.vault_raw("secret.txt")
        with patch.dict(stoff.os.environ, {"FB_VAULT_DIR": str(self.root / "missing")}):
            self.assertFalse(stoff.vault_tree()["available"])
            with self.assertRaises(ValueError):
                stoff.vault_note("00 Start.md")


class StoffApiTests(unittest.TestCase):
    setUpClass = classmethod(base.LocalTests.setUpClass.__func__)
    tearDownClass = classmethod(base.LocalTests.tearDownClass.__func__)
    request = base.LocalTests.request

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        make_stoff(self.root / "lernen")
        make_vault(self.root / "vault")
        self.env = patch.dict(stoff.os.environ, {"FB_STOFF_DIR": str(self.root / "lernen"), "FB_VAULT_DIR": str(self.root / "vault")})
        self.env.start()
        app.JOBS.clear()
        app.write_json(app.DATA / "settings.json", app.DEFAULT)

    def tearDown(self):
        self.env.stop()
        self.temp.cleanup()
        app.JOBS.clear()

    def test_private_routes_need_token(self):
        for route in ("/api/stoff", "/api/vault/tree", "/api/vault/note?path=00%20Start.md", "/api/vault/raw?path=F%C3%A4cher/Mathe/bild.png"):
            self.assertEqual(self.request(route, headers={"X-FB-Token": ""})[0], 403, route)
            self.assertEqual(self.request(route)[0], 200, route)
        code, _, headers = self.request("/api/vault/raw?path=F%C3%A4cher/Mathe/bild.png&t=" + app.TOKEN, headers={"X-FB-Token": ""})
        self.assertEqual(code, 200, "images may carry the token in the URL because <img> cannot send headers")
        self.assertTrue(headers["Content-Type"].startswith("image/png"))
        self.assertEqual(self.request("/api/vault/raw?path=secret.txt&t=wrong", headers={"X-FB-Token": ""})[0], 403)
        self.assertEqual(self.request("/api/vault/note?path=../lernen/_tools/faecher.json")[0], 404)
        self.assertEqual(self.request("/api/stoff/transkript?fach=..&stunde=2026-12-01")[0], 404)
        self.assertEqual(self.request("/api/stoff/transkript?fach=Mathe&stunde=2026-12-01")[1], b"[00:00] Guten Morgen.")

    def test_local_js_lists_all_subjects_with_colours_and_merges_jobs(self):
        job_id = "a" * 32
        (app.DATA / "lessons" / job_id).mkdir(parents=True, exist_ok=True)
        app.write_json(app.DATA / "lessons" / job_id / "quiz.json", [{"thema": "Mittel", "frage": "F?", "antwort": "A.", "kurz": "A.", "fallen": ["B.", "C.", "D.", "E."], "stufe": 2, "id": job_id + "-001"}])
        app.JOBS[job_id] = {"id": job_id, "subject": "am", "date": "2026-12-01", "status": "Done", "count": 1}
        other = "b" * 32
        (app.DATA / "lessons" / other).mkdir(parents=True, exist_ok=True)
        app.write_json(app.DATA / "lessons" / other / "quiz.json", [])
        app.JOBS[other] = {"id": other, "subject": "Chemie", "date": "2026-11-20", "status": "Done", "count": 0}
        code, body, _ = self.request("/daten/local.js")
        self.assertEqual(code, 200)
        js = body.decode()
        subjects = [json.loads(m) for m in __import__("re").findall(r"FB\.fach\((.*)\);", js)]
        by_name = {s["name"]: s for s in subjects}
        self.assertEqual(set(by_name), {"Mathe", "Englisch", "Kaputt", "Chemie"})
        self.assertEqual(by_name["Mathe"]["farbe"], "#1E88E5")
        self.assertEqual(by_name["Mathe"]["emoji"], "📐")
        self.assertEqual(by_name["Mathe"]["id"], stoff.subject_id("Mathe"), "short label 'am' maps onto the configured subject")
        self.assertEqual(by_name["Mathe"]["karten"][0]["datum"], "2026-12-01")
        self.assertEqual(by_name["Englisch"]["karten"], [])
        self.assertEqual(by_name["Chemie"]["id"], stoff.subject_id("Chemie"))
        self.assertNotIn("<", js.replace("\\u003c", ""))

    def test_stoff_api_matches_subject_ids(self):
        code, body, _ = self.request("/api/stoff")
        self.assertEqual(code, 200)
        value = json.loads(body)
        self.assertTrue(value["obsidian"])
        mathe = [f for f in value["faecher"] if f["name"] == "Mathe"][0]
        self.assertEqual(mathe["id"], stoff.subject_id("Mathe"))
        self.assertEqual(mathe["stunden"][0]["themen"][0]["titel"], "Gewichtetes Mittel")
        state = json.loads(self.request("/api/state")[1])
        self.assertTrue(state["vault_available"])
        self.assertTrue(state["stoff_available"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
