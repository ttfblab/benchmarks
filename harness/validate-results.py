#!/usr/bin/env python3
"""Validate every results file against its named schema version.

Usage: python3 harness/validate-results.py [results-dir]
Exit 0 if all files validate, 1 otherwise. Run before committing results.
"""
import json
import sys
from pathlib import Path

try:
    from jsonschema import Draft202012Validator
except ImportError:
    sys.exit("jsonschema package required: pip install jsonschema")

import re

def schema_for(doc, schemas_root):
    m = re.fullmatch(r"ttfblab/(ttfb-result)@(\d+)", doc.get("schema", ""))
    if not m:
        return None, f"unrecognized schema id {doc.get('schema')!r}"
    p = schemas_root / m.group(1) / f"v{m.group(2)}.schema.json"
    if not p.exists():
        return None, f"schema file missing: {p}"
    return Draft202012Validator(json.loads(p.read_text())), None

def main():
    repo = Path(__file__).resolve().parent.parent
    results = Path(sys.argv[1]) if len(sys.argv) > 1 else repo / "results"
    bad = 0
    checked = 0
    for f in sorted(results.rglob("*.json")):
        doc = json.loads(f.read_text())
        v, err = schema_for(doc, repo / "schemas")
        checked += 1
        if err:
            print(f"FAIL {f}: {err}")
            bad += 1
            continue
        errs = list(v.iter_errors(doc))
        if errs:
            for e in errs:
                print(f"FAIL {f}: /{'/'.join(map(str, e.path))}: {e.message}")
            bad += 1
        else:
            print(f"ok   {f}")
    print(f"{checked} file(s) checked, {bad} failure(s)")
    return 1 if bad else 0

if __name__ == "__main__":
    sys.exit(main())
