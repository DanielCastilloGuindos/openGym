#!/usr/bin/env python3
"""Probe Lyfta's search endpoint without writing the production snapshot.

This is intentionally a discovery tool.  The reproducible importer is
``fetch-extended-catalog.py``; this command is useful when checking whether Lyfta has started
returning a new body-part or equipment vocabulary before changing the normaliser.
"""

from __future__ import annotations

import argparse
import json
import urllib.request
from collections import Counter


def fetch(body_part: str) -> list[dict]:
    payload = json.dumps({"query": "", "bodyPart": body_part}).encode("utf-8")
    request = urllib.request.Request(
        "https://www.lyfta.app/api/search",
        data=payload,
        headers={"User-Agent": "openGym catalogue probe/1.0", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=20) as response:
        data = json.loads(response.read().decode("utf-8"))
    return [row for row in data.get("matchedExercises", []) if isinstance(row, dict)]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--body-part", action="append", dest="body_parts")
    args = parser.parse_args()
    body_parts = args.body_parts or [
        "Chest", "Back", "Biceps", "Triceps", "Quadriceps", "Hamstrings", "Shoulders",
        "Calves", "Waist", "Forearms", "Hips", "Cardio", "Neck",
    ]
    rows = {}
    for body_part in body_parts:
        found = fetch(body_part)
        for row in found:
            if row.get("id") is not None:
                rows[str(row["id"])] = row
        print(f"{body_part}: {len(found)} rows")
    print(json.dumps({
        "body_parts": body_parts,
        "unique_rows": len(rows),
        "equipment": Counter(str(row.get("equipment_id", ["unknown"])[0]) for row in rows.values()),
        "body_parts_returned": Counter(str(row.get("body_part_id", ["unknown"])[0]) for row in rows.values()),
    }, ensure_ascii=False, indent=2, default=dict))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
