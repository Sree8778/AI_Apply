"""python -m learning (run from backend/)

  stats             what the training set holds
  train [--bundled] evaluate on held-out forms, pick the threshold, then
                    train on everything and save (to backend/data/learning/,
                    or with --bundled to the model shipped in the repo)
  eval [--gemini]   the saved model on held-out forms; --gemini also runs
                    the current Gemini prompt (needs GEMINI_API_KEY set)
  export [DIR]      train/eval files, including Gemini/Vertex tuning JSONL
"""
import argparse
import collections
import os
import sys

from . import dataset
from .corrections import DATA_DIR, load_corrections
from .model import BUNDLED_MODEL, USER_MODEL, FieldModel, cross_validate, evaluate, load_model, pick_threshold, score


def _table(results):
    print(f"  {'threshold':>9} {'right':>6} {'wrong':>6} {'missed':>7} {'left alone':>11} {'recall':>7}")
    for r in results:
        print(f"  {r['threshold']:>9} {r['right']:>6} {r['wrong']:>6} {r['missed']:>7} {r['left_alone']:>11} {r['recall']:>7.0%}")


def cmd_stats(_):
    examples = dataset.build()
    train, evaluation = dataset.split(examples)
    print(f"examples: {len(examples)} (train {len(train)}, eval {len(evaluation)})")
    print("by source:", dict(collections.Counter(e["source"] for e in examples)))
    print("by attribute:", dict(collections.Counter(e["key"] for e in examples).most_common()))
    print(f"corrections received: {len(load_corrections())}")


def cmd_train(args):
    examples = dataset.build()
    forms = len({e["group"] for e in examples if e["group"] != "seed"})
    results = score(cross_validate(examples))
    print(f"leave-one-form-out over {forms} forms ({sum(e['group'] != 'seed' for e in examples)} fields):")
    _table(results)
    threshold = pick_threshold(results)
    model = FieldModel.train(examples)
    model.threshold = threshold
    model.meta.update({"threshold_from": "lowest with no wrong fills, leaving each form out (floor 0.8)",
                       "sources": dict(collections.Counter(e["source"] for e in examples))})
    path = BUNDLED_MODEL if args.bundled else USER_MODEL
    model.save(path)
    print(f"threshold {threshold}; trained on all {len(examples)} examples -> {path}")


def cmd_eval(args):
    model = load_model()
    if not model:
        print("no model yet: run  python -m learning train")
        return 1
    _, evaluation = dataset.split(dataset.build())
    print(f"saved model (threshold {model.threshold}) on {len(evaluation)} held-out fields:")
    _table(evaluate(model, evaluation, [model.threshold]))
    if args.gemini:
        key = os.environ.get("GEMINI_API_KEY")
        if not key:
            print("GEMINI_API_KEY is not set: skipping Gemini.")
            return 0
        sys.path.insert(0, str(dataset.REPO / "backend"))
        from ai_engine import map_fields_fallback
        fields = [{"id": f"f{i}", "label": e["label"], "type": e["type"], "name": e["name"],
                   "placeholder": e["placeholder"]} for i, e in enumerate(evaluation)]
        got = {}
        for start in range(0, len(fields), 50):
            got.update(map_fields_fallback(key, fields[start:start + 50]))
        right = sum(got.get(f"f{i}") == e["key"] and e["key"] != "other" for i, e in enumerate(evaluation))
        wrong = sum(got.get(f"f{i}") not in (None, "other", e["key"]) for i, e in enumerate(evaluation))
        wanted = sum(e["key"] != "other" for e in evaluation)
        print(f"Gemini: right {right}, wrong {wrong}, of {wanted} fields that want a profile value")
    return 0


def cmd_export(args):
    print(dataset.export(dataset.build(), args.dir or DATA_DIR / "export"))


def main(argv=None):
    parser = argparse.ArgumentParser(prog="python -m learning")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("stats").set_defaults(fn=cmd_stats)
    p = sub.add_parser("train")
    p.add_argument("--bundled", action="store_true")
    p.set_defaults(fn=cmd_train)
    p = sub.add_parser("eval")
    p.add_argument("--gemini", action="store_true")
    p.set_defaults(fn=cmd_eval)
    p = sub.add_parser("export")
    p.add_argument("dir", nargs="?")
    p.set_defaults(fn=cmd_export)
    args = parser.parse_args(argv)
    return args.fn(args) or 0


if __name__ == "__main__":
    sys.exit(main())
