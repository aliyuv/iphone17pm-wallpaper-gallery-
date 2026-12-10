#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
将抓取好的御姐风格壁纸同步到 React 画廊项目:
- 复制 1320x2868 原图到 public/wallpapers/full/
- 生成 440x956 高清 WebP 缩略图到 public/wallpapers/thumb/
- 生成前端元数据 src/data/wallpapers.json
"""

from __future__ import annotations

import json
import re
import shutil
from pathlib import Path
from typing import Dict, List

from PIL import Image

SOURCE_DIR = Path(
    r"c:\Users\Administrator\Desktop\官网\iphone17pm_wallpaper_scraper\wallpapers_iphone17pm_yujie"
)
PROJECT_DIR = Path(r"c:\Users\Administrator\Desktop\官网\yujie-wallpaper-gallery")
FULL_DIR = PROJECT_DIR / "public" / "wallpapers" / "full"
THUMB_DIR = PROJECT_DIR / "public" / "wallpapers" / "thumb"
MANIFEST_PATH = PROJECT_DIR / "src" / "data" / "wallpapers.json"

CATEGORY_META: Dict[str, Dict[str, str]] = {
    "清冷暗黑高级感": {"en": "Noir Minimal", "desc": "冷调留白与克制奢华"},
    "暗夜玫瑰与复古油画": {"en": "Crimson Rose", "desc": "浓烈暗红与油画肌理"},
    "清冷月光与氛围夜景": {"en": "Midnight Mood", "desc": "雨夜霓虹与清冷月色"},
    "法式慵懒与电影感": {"en": "Cinéma Paris", "desc": "胶片颗粒与法式松弛"},
    "高冷御姐艺术插画": {"en": "Atelier Art", "desc": "高阶光影艺术画作"},
    "黑金极简OLED质感": {"en": "Obsidian OLED", "desc": "纯粹深黑与黑金纹理"},
    "小红书御姐精选": {"en": "XHS Curated", "desc": "小红书高赞私藏壁纸"},
    "全网高赞精选": {"en": "Most Loved", "desc": "全网千赞高分口碑壁纸"},
}


def get_dominant_hex(img: Image.Image) -> str:
    small = img.copy().convert("RGB").resize((24, 24))
    pixels = list(small.getdata())
    r = sum(p[0] for p in pixels) // len(pixels)
    g = sum(p[1] for p in pixels) // len(pixels)
    b = sum(p[2] for p in pixels) // len(pixels)
    # 稍微压暗作为优雅的加载底色
    r = max(12, min(55, int(r * 0.45)))
    g = max(12, min(55, int(g * 0.45)))
    b = max(14, min(60, int(b * 0.45)))
    return f"#{r:02x}{g:02x}{b:02x}"


def parse_favorites(filename: str) -> int:
    m = re.search(r"fav(\d+)", filename)
    return int(m.group(1)) if m else 0


def main() -> None:
    FULL_DIR.mkdir(parents=True, exist_ok=True)
    THUMB_DIR.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)

    records: List[Dict] = []
    idx = 0

    for cat_dir in sorted(SOURCE_DIR.iterdir()):
        if not cat_dir.is_dir() or cat_dir.name.startswith("."):
            continue

        cat_name = cat_dir.name
        meta = CATEGORY_META.get(
            cat_name, {"en": "Curated", "desc": "精选高颜值竖屏壁纸"}
        )

        image_files = sorted(
            [
                p
                for p in cat_dir.iterdir()
                if p.is_file() and p.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp")
            ],
            key=lambda p: parse_favorites(p.name),
            reverse=True,
        )

        for img_path in image_files:
            idx += 1
            safe_id = f"wp_{idx:03d}"
            ext = ".png" if img_path.suffix.lower() == ".png" else ".jpg"
            full_target = FULL_DIR / f"{safe_id}{ext}"
            thumb_target = THUMB_DIR / f"{safe_id}.webp"

            shutil.copy2(img_path, full_target)

            with Image.open(img_path) as im:
                width, height = im.size
                dominant = get_dominant_hex(im)
                thumb = im.convert("RGB").resize((440, 956), Image.Resampling.LANCZOS)
                thumb.save(thumb_target, format="WEBP", quality=84, method=4)

            size_kb = round(full_target.stat().st_size / 1024)
            favs = parse_favorites(img_path.name)

            records.append(
                {
                    "id": safe_id,
                    "title": f"{meta['en']} · No.{idx:02d}",
                    "category": cat_name,
                    "categoryEn": meta["en"],
                    "categoryDesc": meta["desc"],
                    "thumbUrl": f"/wallpapers/thumb/{safe_id}.webp",
                    "fullUrl": f"/wallpapers/full/{safe_id}{ext}",
                    "downloadName": f"iPhone17ProMax_{cat_name}_{safe_id}{ext}",
                    "width": width,
                    "height": height,
                    "sizeKB": size_kb,
                    "favorites": favs,
                    "dominantColor": dominant,
                }
            )

    MANIFEST_PATH.write_text(
        json.dumps(records, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"同步完成！共处理 {len(records)} 张壁纸 -> {MANIFEST_PATH}")


if __name__ == "__main__":
    main()
