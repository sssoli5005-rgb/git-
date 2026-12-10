#!/usr/bin/env python3
"""Build a compact perceptual-fingerprint index from cached official images."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
CATALOG_PATH = ROOT / "src" / "data" / "egypt-monuments-official.json"
CURATED_CATALOG_PATH = ROOT / "src" / "data" / "egypt-monuments-curated.json"
IMAGES_DIR = ROOT / "public" / "egypt-monuments-images"
OUTPUT_PATH = ROOT / "src" / "data" / "athara-visual-fingerprints.json"


def normalized_image_url(value: str) -> str:
    try:
        url = urlparse(value)
        return f"{url.scheme.lower()}://{url.netloc.lower()}{url.path}"
    except ValueError:
        return value


def fingerprint(image: Image.Image) -> str:
    grayscale = ImageOps.grayscale(image).convert("L")
    resized = grayscale.resize((64, 64), Image.Resampling.LANCZOS)
    pixels = list(resized.get_flattened_data())
    sample = lambda width, height, x, y: pixels[
        min(63, (y * 64) // height) * 64 + min(63, (x * 64) // width)
    ]
    difference_bits = "".join(
        "1" if sample(9, 8, column, row) > sample(9, 8, column + 1, row) else "0"
        for row in range(8)
        for column in range(8)
    )

    average_pixels = [
        sample(8, 8, column, row)
        for row in range(8)
        for column in range(8)
    ]
    threshold = sum(average_pixels) / len(average_pixels)
    average_bits = "".join("1" if value > threshold else "0" for value in average_pixels)
    return f"{int(difference_bits, 2):016x}{int(average_bits, 2):016x}"


def main() -> None:
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    curated_catalog = json.loads(CURATED_CATALOG_PATH.read_text(encoding="utf-8"))
    curated_by_image = {
        normalized_image_url(image_url): record
        for record in curated_catalog.get("records", [])
        for image_url in record.get("imageUrls", [])
        if isinstance(image_url, str)
    }
    records_by_image: dict[str, dict] = {}
    for record in catalog.get("records", []):
        for local_url in record.get("localImageUrls", []):
            if isinstance(local_url, str):
                records_by_image.setdefault(local_url, record)
    for record in curated_catalog.get("records", []):
        for local_url in record.get("localImageUrls", []):
            if isinstance(local_url, str):
                records_by_image.setdefault(local_url, record)

    entries = []
    for image_path in sorted(IMAGES_DIR.glob("*")):
        if not image_path.is_file():
            continue
        local_url = f"/egypt-monuments-images/{image_path.name}"
        record = records_by_image.get(local_url)
        if not record:
            continue
        remote_image = next(
            (
                url
                for url in record.get("imageUrls", [])
                if normalized_image_url(url) in curated_by_image
            ),
            "",
        )
        if remote_image:
            record = {**record, **curated_by_image[normalized_image_url(remote_image)]}
        try:
            with Image.open(image_path) as image:
                image.load()
                value = fingerprint(image)
        except OSError:
            continue
        entries.append({
            "id": hashlib.sha256(local_url.encode()).hexdigest()[:16],
            "fingerprint": value,
            "title": record.get("title", ""),
            "titleAr": record.get("titleAr", ""),
            "location": record.get("location", ""),
            "locationAr": record.get("locationAr", ""),
            "museum": record.get("museum", ""),
            "period": record.get("period", ""),
            "periodAr": record.get("periodAr", ""),
            "description": record.get("description", ""),
            "descriptionAr": record.get("descriptionAr", ""),
            "sourceTitle": record.get("sourceTitle", ""),
            "sourceTitleAr": record.get("sourceTitleAr", ""),
            "sourceUrl": record.get("sourceUrl", ""),
            "imageUrl": local_url,
        })

    OUTPUT_PATH.write_text(
        json.dumps({"version": 1, "entries": entries}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"Wrote {len(entries)} visual fingerprints to {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
