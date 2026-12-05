"""Offline tests for map_fields_fallback (AI classification of unknown form fields)."""
import pathlib
import sys
import unittest
from unittest import mock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "backend"))
import ai_engine  # noqa: E402


class FieldMappingTests(unittest.TestCase):
    def run_map(self, fields, model_reply):
        with mock.patch.object(ai_engine, "generate_json_with_gemini", return_value=model_reply) as gen:
            out = ai_engine.map_fields_fallback("k", fields, resume_data={"personal": {"email": "secret@x.test"}})
        return out, gen

    def test_keeps_valid_mappings_only(self):
        fields = [{"id": "a", "label": "Surname"}, {"id": "b", "label": "Mobile"}]
        out, _ = self.run_map(fields, {"mappings": [
            {"id": "a", "key": "last_name"},
            {"id": "b", "key": "phone"},
            {"id": "zzz", "key": "email"},        # id we never sent
            {"id": "a", "key": "social_security"},  # not an allowed key
        ]})
        self.assertEqual(out, {"a": "last_name", "b": "phone"})

    def test_sends_no_candidate_data(self):
        _, gen = self.run_map([{"id": "a", "label": "Email"}], {"mappings": []})
        prompt = gen.call_args.args[1]
        self.assertNotIn("secret@x.test", prompt)
        self.assertEqual(gen.call_args.args[2], ai_engine.FIELD_MAP_SCHEMA)

    def test_caps_batch_and_skips_bad_entries(self):
        fields = [{"id": f"f{i}", "label": "x"} for i in range(100)] + ["junk", {"label": "no id"}]
        _, gen = self.run_map(fields, {"mappings": []})
        prompt = gen.call_args.args[1]
        self.assertIn('"f59"', prompt)
        self.assertNotIn('"f60"', prompt)

    def test_empty_input_makes_no_call(self):
        out, gen = self.run_map([], {"mappings": []})
        self.assertEqual(out, {})
        gen.assert_not_called()

    def test_schema_enum_matches_allowed_keys(self):
        enum = ai_engine.FIELD_MAP_SCHEMA["properties"]["mappings"]["items"]["properties"]["key"]["enum"]
        self.assertEqual(enum, ai_engine.FIELD_MAP_KEYS)
        self.assertIn("other", enum)


if __name__ == "__main__":
    unittest.main()
