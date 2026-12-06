"""Learning from corrections: storage, dataset, classifier, endpoints."""
import json
import pathlib
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "backend"))
from learning import corrections, dataset, model as model_mod  # noqa: E402
from learning.model import FieldModel, pick_threshold, score  # noqa: E402


class CorrectionsTest(unittest.TestCase):
    def test_keeps_labels_and_attributes_only(self):
        with tempfile.TemporaryDirectory() as d:
            saved = corrections.add_corrections([
                {"label": "Mobile", "to": "phone", "from": None, "host": "x.test", "value": "5550001234"},
                {"label": "Referrer", "to": "other", "from": "full_name"},
                {"label": "Bad", "to": "ssn"},                 # not an attribute
                {"label": "", "to": "email"},                  # no label
                {"label": "Bad from", "to": "email", "from": "card"},
                "not a dict",
            ], data_dir=d)
            rows = corrections.load_corrections(d)
            raw = (pathlib.Path(d) / corrections.CORRECTIONS_FILE).read_text(encoding="utf-8")
        self.assertEqual(saved, 2)
        self.assertEqual([(r["label"], r["to"]) for r in rows], [("Mobile", "phone"), ("Referrer", "other")])
        self.assertNotIn("5550001234", raw)


class DatasetTest(unittest.TestCase):
    def test_fixtures_and_seed(self):
        examples = dataset.build(corrections=[])
        sources = {e["source"] for e in examples}
        self.assertEqual(sources, {"seed", "fixture"})
        self.assertTrue(all(e["key"] in corrections.FIELD_KEYS for e in examples))
        self.assertIn(("Name", "full_name"), {(e["label"], e["key"]) for e in examples if e["source"] == "fixture"})

    def test_split_keeps_forms_whole_and_seed_in_training(self):
        train, evaluation = dataset.split(dataset.build(corrections=[]))
        self.assertTrue(evaluation)
        self.assertFalse({e["group"] for e in train} & {e["group"] for e in evaluation})
        self.assertNotIn("seed", {e["group"] for e in evaluation})

    def test_a_correction_overrides_the_same_label_on_the_same_site(self):
        rows = [{"label": "Contact", "to": "email", "host": "a.test"},
                {"label": "Contact", "to": "phone", "host": "a.test"}]
        got = [e for e in dataset.build(corrections=rows) if e["source"] == "correction"]
        self.assertEqual([(e["label"], e["key"]) for e in got], [("Contact", "phone")])

    def test_tuning_export(self):
        with tempfile.TemporaryDirectory() as d:
            counts = dataset.export(dataset.build(corrections=[]), d)
            line = (pathlib.Path(d) / "gemini_tuning_train.jsonl").read_text(encoding="utf-8").splitlines()[0]
        record = json.loads(line)
        self.assertEqual([c["role"] for c in record["contents"]], ["user", "model"])
        self.assertIn(record["contents"][1]["parts"][0]["text"], corrections.FIELD_KEYS)
        self.assertGreater(counts["eval"], 0)
        self.assertGreater(counts["train"], counts["eval"])


class ModelTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model = FieldModel.train(dataset.build(corrections=[]))

    def test_learns_the_wordings(self):
        for label, key in [("Surname", "last_name"), ("E-mail", "email"), ("Mobile phone", "phone"),
                           ("LinkedIn profile URL", "linkedin"), ("Who referred you?", "other")]:
            self.assertEqual(self.model.predict({"label": label, "type": "text"})[0], key, label)

    def test_round_trip_and_threshold(self):
        with tempfile.TemporaryDirectory() as d:
            self.model.threshold = 0.95
            self.model.save(pathlib.Path(d) / "m.json")
            loaded = FieldModel.load(pathlib.Path(d) / "m.json")
        self.assertEqual(loaded.predict({"label": "Email address"})[0], "email")
        self.assertIsNone(loaded.confident({"label": "zzqx"}))

    def test_threshold_is_never_below_the_floor(self):
        results = score([("email", "email", 0.6), ("other", "phone", 0.5)])
        self.assertGreaterEqual(pick_threshold(results), model_mod.MIN_THRESHOLD)
        results = score([("email", "email", 0.9), ("other", "phone", 0.96)])
        self.assertEqual(pick_threshold(results), 0.97)

    def test_bundled_model_loads(self):
        with mock.patch.object(model_mod, "USER_MODEL", pathlib.Path(tempfile.gettempdir()) / "no_such_model.json"):
            m = model_mod.load_model()
        self.assertIsNotNone(m)
        self.assertGreaterEqual(m.threshold, model_mod.MIN_THRESHOLD)


class EndpointTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import app
        cls.app = app
        cls.client = app.app.test_client()

    def setUp(self):
        patcher = mock.patch.object(model_mod, "USER_MODEL", pathlib.Path(tempfile.gettempdir()) / "no_such_model.json")
        patcher.start()
        self.addCleanup(patcher.stop)

    FIELDS = [{"id": "m0", "label": "Email address", "type": "email"},
              {"id": "m1", "label": "Favourite colour of your first car", "type": "text"}]

    def test_map_dom_without_a_key_answers_from_the_model(self):
        r = self.client.post("/api/map-dom", json={"fields": self.FIELDS})
        body = r.get_json()
        self.assertEqual(r.status_code, 200)
        self.assertEqual(body["mappings"], {"m0": "email"})
        self.assertEqual(body["source"], {"m0": "model"})
        self.assertTrue(body["partial"])

    def test_map_dom_asks_gemini_only_for_the_rest(self):
        with mock.patch.object(self.app, "map_fields_fallback", return_value={"m1": "other"}) as gem:
            body = self.client.post("/api/map-dom", json={"fields": self.FIELDS},
                                    headers={"X-Gemini-Key": "k"}).get_json()
        self.assertEqual([f["id"] for f in gem.call_args.args[1]], ["m1"])
        self.assertEqual(body["mappings"], {"m0": "email", "m1": "other"})
        self.assertFalse(body["partial"])

    def test_corrections_endpoint(self):
        with tempfile.TemporaryDirectory() as d, mock.patch.object(corrections, "DATA_DIR", pathlib.Path(d)):
            r = self.client.post("/api/learning/corrections",
                                 json={"corrections": [{"label": "Mobile", "to": "phone"}, {"label": "x", "to": "nope"}]})
            self.assertEqual(r.get_json(), {"saved": 1})
            self.assertEqual(self.client.get("/api/learning/stats").get_json()["corrections"], 1)
        self.assertEqual(self.client.post("/api/learning/corrections", json={}).status_code, 400)


if __name__ == "__main__":
    unittest.main()
