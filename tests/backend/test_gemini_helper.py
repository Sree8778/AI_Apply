"""Offline tests for the Gemini helper in backend/ai_engine.py (no key, no network).

    backend\.venv\Scripts\python.exe -m unittest discover -s tests/backend
"""
import json
import pathlib
import sys
import unittest
from unittest import mock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "backend"))
import ai_engine  # noqa: E402
from google.genai import errors as genai_errors  # noqa: E402


def api_error(code, message):
    return genai_errors.APIError(code, {"error": {"code": code, "message": message, "status": "X"}})


class FakeModels:
    def __init__(self, behaviour):
        self.behaviour = behaviour  # model name -> text, or an exception to raise
        self.calls = []

    def generate_content(self, model, contents, config):
        self.calls.append((model, config))
        result = self.behaviour.get(model, api_error(404, f"models/{model} is not found"))
        if isinstance(result, Exception):
            raise result
        return mock.Mock(text=result)


def fake_client(behaviour):
    models = FakeModels(behaviour)
    return models, mock.patch.object(ai_engine.genai, "Client", return_value=mock.Mock(models=models))


class GeminiHelperTests(unittest.TestCase):
    def setUp(self):
        patcher = mock.patch.dict("os.environ", {"GEMINI_MODELS": "model-a,model-b"})
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_missing_key_fails_clearly(self):
        with self.assertRaisesRegex(ValueError, "missing"):
            ai_engine.generate_with_gemini("", "hi")

    def test_falls_back_past_unavailable_model(self):
        models, patch = fake_client({"model-b": "  hello  "})
        with patch:
            self.assertEqual(ai_engine.generate_with_gemini("k", "hi"), "hello")
        self.assertEqual([m for m, _ in models.calls], ["model-a", "model-b"])

    def test_other_errors_are_not_swallowed(self):
        models, patch = fake_client({"model-a": api_error(429, "quota exceeded"), "model-b": "never"})
        with patch, self.assertRaises(genai_errors.APIError):
            ai_engine.generate_with_gemini("k", "hi")
        self.assertEqual(len(models.calls), 1)

    def test_structured_output_sets_json_schema(self):
        schema = {"type": "object", "properties": {"x": {"type": "integer"}}, "required": ["x"]}
        models, patch = fake_client({"model-a": json.dumps({"x": 3})})
        with patch:
            self.assertEqual(ai_engine.generate_json_with_gemini("k", "hi", schema), {"x": 3})
        config = models.calls[0][1]
        self.assertEqual(config.response_mime_type, "application/json")
        self.assertEqual(config.response_json_schema, schema)

    def test_all_models_unavailable_raises_last_error(self):
        _, patch = fake_client({})
        with patch, self.assertRaisesRegex(genai_errors.APIError, "model-b"):
            ai_engine.generate_with_gemini("k", "hi")


if __name__ == "__main__":
    unittest.main()
