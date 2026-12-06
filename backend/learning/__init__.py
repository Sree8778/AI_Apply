"""Learning from corrections: the training set and the local field classifier.

    corrections.py  corrections the extension sends (labels and attribute
                    names only, never a candidate's values)
    dataset.py      examples from the hand-labelled autofill fixtures, the
                    seed wordings and the corrections; train/eval split;
                    export for Gemini / Vertex AI supervised tuning
    model.py        a small classifier (label -> profile attribute) trained
                    here, used by /api/map-dom ahead of (or without) Gemini

    python -m learning stats | train | eval | export
"""
from .model import FieldModel, load_model  # noqa: F401
