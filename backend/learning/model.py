"""A small classifier from a form field's description to the profile
attribute it asks for: multinomial logistic regression over word, word-pair
and character-trigram features, trained here in plain Python (no extra
dependencies; a few hundred examples train in seconds).

It only answers when its probability reaches the model's threshold, which
training picks as the lowest value that made no wrong fill on held-out
forms. Below it, the caller asks Gemini or leaves the field alone.
"""
import json
import math
import random
import re
from pathlib import Path

from .corrections import DATA_DIR, FIELD_KEYS

BUNDLED_MODEL = Path(__file__).resolve().parent / "field_model.json"
USER_MODEL = DATA_DIR / "field_model.json"
THRESHOLDS = [0.5, 0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 0.97, 0.99]
DEFAULT_THRESHOLD = 0.9

_WORD = re.compile(r"[^\W_]+", re.UNICODE)


def _words(text):
    text = re.sub(r"([a-z])([A-Z])", r"\1 \2", text or "")
    return [w.lower() for w in _WORD.findall(text)]


def features(field):
    label = field.get("label") or ""
    words = _words(label)
    feats = {"bias"}
    feats.update("w:" + w for w in words)
    feats.update("b:" + a + "_" + b for a, b in zip(words, words[1:]))
    for w in words:
        padded = f"<{w}>"
        feats.update("c:" + padded[i:i + 3] for i in range(len(padded) - 2))
    if words:
        feats.add("first:" + words[0])
        feats.add("len:" + str(min(len(words), 8)))
    if "?" in label:
        feats.add("question")
    feats.add("type:" + (field.get("type") or "text").lower())
    feats.update("n:" + w for w in _words(field.get("name") or ""))
    feats.update("p:" + w for w in _words(field.get("placeholder") or ""))
    return feats


class FieldModel:
    def __init__(self, weights=None, threshold=DEFAULT_THRESHOLD, meta=None):
        self.weights = weights or {}  # feature -> [weight per class]
        self.threshold = threshold
        self.meta = meta or {}

    # -- training ---------------------------------------------------------
    @classmethod
    def train(cls, examples, epochs=40, rate=0.3, l2=1e-4, seed=7):
        k = len(FIELD_KEYS)
        index = {key: i for i, key in enumerate(FIELD_KEYS)}
        data = [(features(e), index[e["key"]]) for e in examples if e.get("key") in index]
        w = {}
        rng = random.Random(seed)
        for epoch in range(epochs):
            rng.shuffle(data)
            lr = rate / (1 + epoch * 0.1)
            for feats, y in data:
                probs = cls._softmax(cls._scores(w, feats, k))
                for f in feats:
                    row = w.setdefault(f, [0.0] * k)
                    for c in range(k):
                        grad = probs[c] - (1.0 if c == y else 0.0)
                        row[c] -= lr * (grad + l2 * row[c])
        weights = {f: [round(x, 5) for x in row] for f, row in w.items() if any(abs(x) > 1e-3 for x in row)}
        return cls(weights, meta={"examples": len(data)})

    # -- prediction -------------------------------------------------------
    @staticmethod
    def _scores(w, feats, k):
        s = [0.0] * k
        for f in feats:
            row = w.get(f)
            if row:
                for c in range(k):
                    s[c] += row[c]
        return s

    @staticmethod
    def _softmax(s):
        m = max(s)
        e = [math.exp(x - m) for x in s]
        t = sum(e)
        return [x / t for x in e]

    def predict(self, field):
        probs = self._softmax(self._scores(self.weights, features(field), len(FIELD_KEYS)))
        best = max(range(len(probs)), key=probs.__getitem__)
        return FIELD_KEYS[best], probs[best]

    def confident(self, field):
        """The attribute, when the model is sure enough to fill it; else None."""
        if not self.weights:
            return None
        key, p = self.predict(field)
        return key if p >= self.threshold else None

    # -- files ------------------------------------------------------------
    def save(self, path):
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"keys": FIELD_KEYS, "threshold": self.threshold, "meta": self.meta,
                                    "weights": self.weights}, separators=(",", ":")), encoding="utf-8")

    @classmethod
    def load(cls, path):
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        if data.get("keys") != FIELD_KEYS:
            raise ValueError("model was trained for a different set of attributes")
        return cls(data["weights"], data.get("threshold", DEFAULT_THRESHOLD), data.get("meta"))


MIN_THRESHOLD = 0.8  # never fill on less, whatever the held-out data says


def score(predictions, thresholds=THRESHOLDS):
    """predictions: [(wanted key, predicted key, probability)]. Per
    threshold: right fills, wrong fills (the costly mistake: a value in a
    field that wanted something else), misses, fields correctly left alone."""
    out = []
    wanted = sum(w != "other" for w, _, _ in predictions)
    for t in thresholds:
        right = wrong = missed = left_alone = 0
        for want, key, p in predictions:
            fills = p >= t and key != "other"
            if want == "other":
                wrong += fills
                left_alone += not fills
            elif fills:
                right += key == want
                wrong += key != want
            else:
                missed += 1
        out.append({"threshold": t, "right": right, "wrong": wrong, "missed": missed,
                    "left_alone": left_alone, "recall": right / wanted if wanted else 0.0})
    return out


def evaluate(model, examples, thresholds=THRESHOLDS):
    return score([(e["key"], *model.predict(e)) for e in examples], thresholds)


def cross_validate(examples, **train_args):
    """Leave one form out: each fixture/site is predicted by a model that
    never saw it (seed wordings are always in training)."""
    groups = sorted({e["group"] for e in examples if e["group"] != "seed"})
    predictions = []
    for g in groups:
        model = FieldModel.train([e for e in examples if e["group"] != g], **train_args)
        predictions += [(e["key"], *model.predict(e)) for e in examples if e["group"] == g]
    return predictions


def pick_threshold(results):
    safe = [r["threshold"] for r in results if r["wrong"] == 0 and r["threshold"] >= MIN_THRESHOLD]
    return min(safe) if safe else max(THRESHOLDS)


_cached = {"path": None, "mtime": None, "model": None}


def load_model():
    """The candidate's own retrained model if there is one, else the bundled
    model; reloaded when its file changes. None when neither exists."""
    path = USER_MODEL if USER_MODEL.exists() else BUNDLED_MODEL
    if not path.exists():
        return None
    mtime = path.stat().st_mtime
    if _cached["path"] != path or _cached["mtime"] != mtime:
        try:
            _cached.update(path=path, mtime=mtime, model=FieldModel.load(path))
        except (OSError, ValueError, KeyError):
            _cached.update(path=path, mtime=mtime, model=None)
    return _cached["model"]
