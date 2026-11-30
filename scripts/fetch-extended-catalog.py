#!/usr/bin/env python3
"""Fetch and validate the optional Lyfta exercise catalogue.

The generated files are public frontend assets, not runtime ``data/`` state.  The catalogue and
the detail map are kept separate so the picker can load the cheap index first and only request the
detail map when an extended exercise is opened.

The source is an external website and may change its Next.js endpoints.  Always review the source
and licensing before replacing the committed snapshot.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_CATALOG = ROOT / "frontend" / "public" / "exercises_extended_catalog.json"
DEFAULT_DETAILS = ROOT / "frontend" / "public" / "exercises_extended_details.json"
USER_AGENT = "openGym extended catalogue importer/1.0"


def get_json(url: str, *, timeout: int = 20, retries: int = 2):
    last_error = None
    for attempt in range(retries + 1):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return json.loads(response.read().decode("utf-8"))
        except (OSError, urllib.error.HTTPError, json.JSONDecodeError) as error:
            last_error = error
            if attempt < retries:
                time.sleep(0.5 * (attempt + 1))
    raise RuntimeError(f"request failed after {retries + 1} attempts: {url}: {last_error}")


def get_build_id() -> str:
    request = urllib.request.Request("https://www.lyfta.app/exercises", headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=20) as response:
        html = response.read().decode("utf-8")
    match = re.search(r'"buildId":"([^"]+)"', html)
    if not match:
        raise RuntimeError("could not find the Next.js buildId on lyfta.app")
    return match.group(1)


def get_all_slugs(sitemap: str) -> list[str]:
    xml = get_json(sitemap) if sitemap.endswith(".json") else None
    if xml is not None:
        raise RuntimeError("the sitemap must be XML, not JSON")
    request = urllib.request.Request(sitemap, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=20) as response:
        text = response.read().decode("utf-8")
    found = re.findall(r"https://www\.lyfta\.app/exercise/([a-zA-Z0-9_-]+)", text)
    return list(dict.fromkeys(found))


def fetch_detail(build_id: str, slug: str) -> tuple[str, dict | None, str | None]:
    url = f"https://www.lyfta.app/_next/data/{build_id}/exercise/{slug}.json"
    try:
        data = get_json(url, timeout=20)
        return slug, data.get("pageProps", {}).get("firstData"), None
    except Exception as error:  # noqa: BLE001 - failures are reported in the final summary
        return slug, None, str(error)


def normalize_exercise(raw: dict, slug: str) -> tuple[dict, dict]:
    if not raw or not raw.get("id") or not str(raw.get("name", "")).strip():
        raise ValueError(f"{slug}: response has no usable id/name")
    image = raw.get("image_name") or ""
    video = raw.get("video_file") or ""
    match = re.search(r"/([0-9]{4})[0-9]{4}-", image) or re.search(r"/([0-9]{4})[0-9]{4}-", video)
    body_parts = raw.get("body_part_id") or []
    equipment = raw.get("equipment_id") or []
    exercise_id = f"ext_{raw['id']}"
    catalogue = {
        "id": exercise_id,
        "slug": slug,
        "source": "lyfta",
        "n": str(raw.get("name", "")).strip(),
        "bp": str(body_parts[0] if body_parts else "full body").lower(),
        "eq": str(equipment[0] if equipment else "body weight").lower(),
        "gvId": match.group(1) if match else None,
        "img": image,
        "video": video,
    }
    details = {
        "st": raw.get("ex_instructions") or [],
        "tips": raw.get("exercise_tips") or [],
        "overview": raw.get("overview") or "",
    }
    return catalogue, {exercise_id: details}


def load_checkpoint(path: Path) -> tuple[dict[str, dict], dict[str, dict]]:
    if not path.exists():
        return {}, {}
    rows = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(rows, list):
        raise RuntimeError(f"catalogue checkpoint must be a JSON array: {path}")
    # Older snapshots did not include slug.  They remain readable and are keyed by id until the
    # next successful fetch replaces the row with the reproducible shape above.
    catalogue = {}
    for row in rows:
        if not isinstance(row, dict) or not row.get("id"):
            continue
        catalogue[str(row.get("slug") or row["id"])] = row
    return catalogue, {}


def write_snapshot(catalogue: dict[str, dict], details: dict[str, dict], catalog_path: Path, details_path: Path):
    catalog_path.parent.mkdir(parents=True, exist_ok=True)
    details_path.parent.mkdir(parents=True, exist_ok=True)
    rows = sorted(catalogue.values(), key=lambda row: (row.get("n", "").lower(), row.get("id", "")))
    catalog_path.write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    details_path.write_text(json.dumps(details, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", type=Path, default=DEFAULT_CATALOG)
    parser.add_argument("--details", type=Path, default=DEFAULT_DETAILS)
    parser.add_argument("--sitemap", default="https://www.lyfta.app/sitemaps/sitemap1.xml")
    parser.add_argument("--build-id", help="reuse a known Next.js build id instead of discovering it")
    parser.add_argument("--workers", type=int, default=8)
    parser.add_argument("--limit", type=int, help="fetch only the first N slugs (for a smoke run)")
    parser.add_argument("--no-resume", action="store_true", help="ignore the existing catalogue snapshot")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    if args.workers < 1:
        raise SystemExit("--workers must be positive")
    slugs = get_all_slugs(args.sitemap)
    if args.limit:
        slugs = slugs[: max(0, args.limit)]
    catalogue, _ = ({}, {}) if args.no_resume else load_checkpoint(args.catalog)
    existing_ids = {row.get("id") for row in catalogue.values()}
    pending = [slug for slug in slugs if slug not in catalogue]
    build_id = args.build_id or get_build_id()
    print(f"Lyfta slugs: {len(slugs)}; checkpoint rows: {len(catalogue)}; pending: {len(pending)}")
    print(f"Next.js build id: {build_id}")

    failures: list[tuple[str, str]] = []
    details: dict[str, dict] = {}
    if args.details.exists() and not args.no_resume:
        raw_details = json.loads(args.details.read_text(encoding="utf-8"))
        if isinstance(raw_details, dict):
            details.update(raw_details)

    with ThreadPoolExecutor(max_workers=args.workers) as executor:
        jobs = [executor.submit(fetch_detail, build_id, slug) for slug in pending]
        for done in as_completed(jobs):
            slug, raw, error = done.result()
            if error:
                failures.append((slug, error))
                continue
            try:
                row, row_details = normalize_exercise(raw, slug)
                # Replace a legacy id-keyed checkpoint row when the live response reveals its slug.
                for key, old in list(catalogue.items()):
                    if old.get("id") == row["id"]:
                        del catalogue[key]
                catalogue[slug] = row
                details.update(row_details)
            except Exception as error:  # noqa: BLE001 - report the exact bad response
                failures.append((slug, str(error)))

    write_snapshot(catalogue, details, args.catalog, args.details)
    print(f"Wrote {len(catalogue)} catalogue rows and {len(details)} detail rows")
    if failures:
        print(f"Failures: {len(failures)}", file=sys.stderr)
        for slug, error in failures[:20]:
            print(f"  {slug}: {error}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
