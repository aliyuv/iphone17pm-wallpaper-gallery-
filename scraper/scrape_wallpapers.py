#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
iPhone 17 Pro Max 御姐风格高颜值壁纸多源抓取脚本 (v2)

屏幕规格:
  - 机型: iPhone 17 Pro Max (6.9 英寸 Super Retina XDR OLED)
  - 物理分辨率: 1320 x 2868 像素 (约 9:19.55)

多专业壁纸源:
  1. Wallhaven 官方公开 API (高收藏竖屏精品原图)
  2. WallpapersCraft 专业手机壁纸站 (1440x2560 QHD 评分榜精选)
  3. 小红书 URL 批量导入 (--urls-file) + 自动调用 GitHub LaMa / OpenCV 去水印模块

使用示例:
  python scrape_wallpapers.py --sources wallhaven wallpaperscraft --per-category 30
  python scrape_wallpapers.py --urls-file xhs_urls.txt --import-category 小红书御姐精选 --remove-watermark
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

import requests
from PIL import Image, ImageOps

try:
    from watermark_remover import remove_watermark
except ImportError:
    remove_watermark = None  # type: ignore

# ============================================================
# iPhone 17 Pro Max 屏幕精准分辨率
# ============================================================
TARGET_WIDTH = 1320
TARGET_HEIGHT = 2868

WALLHAVEN_API_URL = "https://wallhaven.cc/api/v1/search"
WALLPAPERSCRAFT_BASE = "https://wallpaperscraft.com"

# 御姐风格壁纸分类与多源关键词配置
STYLE_PRESETS: Dict[str, Dict[str, Any]] = {
    "清冷暗黑高级感": {
        "queries": [
            "dark aesthetic minimal",
            "black luxury",
            "monochrome dark",
            "dark silk",
            "black gold",
            "minimalist dark",
            "black aesthetic",
        ],
        "wh_categories": "100",
        "wpc_catalogs": ["dark", "minimalism"],
    },
    "暗夜玫瑰与复古油画": {
        "queries": [
            "dark rose",
            "red rose dark",
            "black rose",
            "dark floral",
            "vintage flowers dark",
            "crimson rose",
            "red flowers aesthetic",
        ],
        "wh_categories": "100",
        "wpc_catalogs": ["flowers"],
    },
    "清冷月光与氛围夜景": {
        "queries": [
            "dark moon night",
            "rainy city night",
            "tokyo night rain",
            "dark ocean waves",
            "moody night sky",
            "moonlight aesthetic",
            "night reflection rain",
        ],
        "wh_categories": "100",
        "wpc_catalogs": ["city", "space"],
    },
    "法式慵懒与电影感": {
        "queries": [
            "paris night",
            "cinematic night",
            "moody aesthetic",
            "dark autumn",
            "red aesthetic dark",
            "vintage aesthetic",
            "sunset silhouette",
        ],
        "wh_categories": "100",
        "wpc_catalogs": ["nature", "macro"],
    },
    "高冷御姐艺术插画": {
        "queries": [
            "wlop",
            "guweiz",
            "dark fantasy woman",
            "gothic queen",
            "elegant dark woman",
            "nixeu",
            "digital art woman dark",
        ],
        "wh_categories": "110",
        "wpc_catalogs": ["art"],
    },
    "黑金极简OLED质感": {
        "queries": [
            "black marble",
            "amoled dark",
            "dark abstract minimal",
            "obsidian minimal",
            "black texture",
            "dark waves abstract",
        ],
        "wh_categories": "100",
        "wpc_catalogs": ["black", "textures"],
    },
    "全网高赞精选": {
        "queries": [
            "",
            "aesthetic",
            "sunset sea",
            "city night",
            "flowers",
            "minimalist",
            "sky clouds",
        ],
        "wh_categories": "110",
        "wpc_catalogs": ["nature", "city"],
    },
}

DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json",
}


class WallpaperClient:
    """多源壁纸抓取客户端，内置限流退避与并发安全下载。"""

    def __init__(self, api_key: Optional[str] = None, timeout: int = 25) -> None:
        self.api_key = api_key
        self.timeout = timeout
        self.session = requests.Session()
        self.session.headers.update(DEFAULT_HEADERS)

    def search_wallhaven(
        self,
        query: str,
        wh_categories: str = "100",
        sorting: str = "favorites",
        page: int = 1,
        atleast: Optional[str] = None,
    ) -> Dict[str, Any]:
        params: Dict[str, Any] = {
            "q": query,
            "categories": wh_categories,
            "purity": "100",
            "ratios": "portrait",
            "sorting": sorting,
            "order": "desc",
            "page": page,
        }
        if sorting == "toplist":
            params["topRange"] = "1y"
        if atleast:
            params["atleast"] = atleast
        if self.api_key:
            params["apikey"] = self.api_key

        for attempt in range(1, 5):
            try:
                resp = self.session.get(
                    WALLHAVEN_API_URL, params=params, timeout=self.timeout
                )
                if resp.status_code == 429:
                    wait_sec = 5 * attempt
                    print(f"  [限流] Wallhaven 等待 {wait_sec}s 后重试...")
                    time.sleep(wait_sec)
                    continue
                resp.raise_for_status()
                return resp.json()
            except requests.RequestException as exc:
                if attempt == 4:
                    print(f"  [错误] Wallhaven 搜索 '{query}' 第 {page} 页失败: {exc}")
                    return {"data": [], "meta": {"last_page": 1}}
                time.sleep(2 * attempt)
        return {"data": [], "meta": {"last_page": 1}}

    def search_wallpaperscraft(
        self, catalog: str, page: int = 1, resolution: str = "1440x2560"
    ) -> List[Dict[str, Any]]:
        """抓取 WallpapersCraft 专业手机壁纸站评分榜高分辨率竖图。"""
        if page == 1:
            url = f"{WALLPAPERSCRAFT_BASE}/catalog/{catalog}/ratings/{resolution}"
        else:
            url = f"{WALLPAPERSCRAFT_BASE}/catalog/{catalog}/ratings/{resolution}/page{page}"

        headers = {
            "User-Agent": DEFAULT_HEADERS["User-Agent"],
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        }
        try:
            resp = requests.get(url, headers=headers, timeout=self.timeout)
            if resp.status_code != 200:
                return []
            # 提取缩略图并转换为 1440x2560 完整高清原图链接
            thumbs = re.findall(
                r"https://images\.wallpaperscraft\.com/image/single/([a-zA-Z0-9_\-]+)_168x300\.jpg",
                resp.text,
            )
            seen: Set[str] = set()
            results: List[Dict[str, Any]] = []
            for slug in thumbs:
                if slug in seen:
                    continue
                seen.add(slug)
                wid = "wpc_" + hashlib.md5(slug.encode("utf-8")).hexdigest()[:8]
                results.append(
                    {
                        "id": wid,
                        "path": f"https://images.wallpaperscraft.com/image/single/{slug}_{resolution}.jpg",
                        "dimension_x": 1440,
                        "dimension_y": 2560,
                        "favorites": 50,  # 评分榜默认高分
                        "source": "wallpaperscraft",
                    }
                )
            return results
        except requests.RequestException as exc:
            print(f"  [错误] WallpapersCraft '{catalog}' 第 {page} 页失败: {exc}")
            return []

    def download_bytes(
        self, url: str, referer: Optional[str] = None
    ) -> Optional[bytes]:
        img_headers = {
            "User-Agent": DEFAULT_HEADERS["User-Agent"],
            "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        }
        if referer:
            img_headers["Referer"] = referer
        for attempt in range(1, 4):
            try:
                resp = requests.get(url, headers=img_headers, timeout=self.timeout)
                if resp.status_code == 429:
                    time.sleep(4 * attempt)
                    continue
                resp.raise_for_status()
                return resp.content
            except requests.RequestException:
                if attempt == 3:
                    return None
                time.sleep(2 * attempt)
        return None


def is_valid_candidate(
    item: Dict[str, Any],
    min_width: int,
    min_height: int,
    min_favorites: int,
) -> bool:
    width = int(item.get("dimension_x", 0))
    height = int(item.get("dimension_y", 0))
    favorites = int(item.get("favorites", 0))

    if width < min_width or height < min_height:
        return False
    if height <= width:
        return False
    if favorites < min_favorites:
        return False

    ratio = width / height
    if ratio > 0.72 or ratio < 0.32:
        return False
    return True


def process_and_save_image(
    raw_bytes: bytes,
    save_path: Path,
    keep_original: bool = False,
    output_format: str = "jpg",
    do_remove_watermark: bool = False,
) -> Tuple[bool, str]:
    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img = ImageOps.exif_transpose(img)
            orig_info = f"{img.width}x{img.height}"
            wm_tag = ""

            if do_remove_watermark and remove_watermark is not None:
                img, repaired, engine = remove_watermark(img)
                if repaired:
                    wm_tag = f" [已去水印:{engine}]"

            if not keep_original:
                img = ImageOps.fit(
                    img,
                    (TARGET_WIDTH, TARGET_HEIGHT),
                    method=Image.Resampling.LANCZOS,
                    centering=(0.5, 0.5),
                )

            save_path.parent.mkdir(parents=True, exist_ok=True)
            if output_format.lower() == "png":
                if img.mode not in ("RGB", "RGBA"):
                    img = img.convert("RGB")
                img.save(save_path, format="PNG", optimize=True)
            else:
                if img.mode != "RGB":
                    img = img.convert("RGB")
                img.save(save_path, format="JPEG", quality=95, subsampling=0)

            return True, f"{orig_info} -> {img.width}x{img.height}{wm_tag}"
    except Exception as exc:
        return False, str(exc)


def load_history(history_file: Path) -> Set[str]:
    if history_file.exists():
        try:
            data = json.loads(history_file.read_text(encoding="utf-8"))
            if isinstance(data, list):
                return set(str(x) for x in data)
        except Exception:
            pass
    return set()


def save_history(history_file: Path, downloaded_ids: Set[str]) -> None:
    history_file.parent.mkdir(parents=True, exist_ok=True)
    history_file.write_text(
        json.dumps(sorted(downloaded_ids), ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def collect_candidates_for_category(
    client: WallpaperClient,
    category_name: str,
    config: Dict[str, Any],
    limit: int,
    downloaded_ids: Set[str],
    sources: List[str],
    min_width: int,
    min_height: int,
    min_favorites: int,
    sorting: str,
    max_pages_per_query: int,
) -> List[Dict[str, Any]]:
    candidates: List[Dict[str, Any]] = []
    seen_in_cat: Set[str] = set()

    print(f"\n=== 正在检索分类: 【{category_name}】 (目标新增 {limit} 张) ===")

    # 1. WallpapersCraft 专业手机壁纸站（速度快、评分高、无 429 限制）
    if "wallpaperscraft" in sources:
        wpc_catalogs: List[str] = config.get("wpc_catalogs", [])
        wpc_quota = limit // 2 if "wallhaven" in sources else limit
        wpc_collected = 0
        for catalog in wpc_catalogs:
            if wpc_collected >= wpc_quota:
                break
            for page in range(1, max_pages_per_query + 2):
                if wpc_collected >= wpc_quota:
                    break
                items = client.search_wallpaperscraft(catalog=catalog, page=page)
                if not items:
                    break
                for item in items:
                    wid = str(item["id"])
                    if wid in downloaded_ids or wid in seen_in_cat:
                        continue
                    seen_in_cat.add(wid)
                    candidates.append(item)
                    wpc_collected += 1
                    if wpc_collected >= wpc_quota:
                        break
                time.sleep(0.5)

    # 2. Wallhaven 官方公开 API
    if "wallhaven" in sources and len(candidates) < limit:
        queries: List[str] = config["queries"]
        wh_categories: str = config.get("wh_categories", "100")
        atleast = f"{min_width}x{min_height}"

        for query in queries:
            if len(candidates) >= limit:
                break
            for page in range(1, max_pages_per_query + 1):
                if len(candidates) >= limit:
                    break
                result = client.search_wallhaven(
                    query=query,
                    wh_categories=wh_categories,
                    sorting=sorting,
                    page=page,
                    atleast=atleast,
                )
                items = result.get("data", [])
                if not items:
                    break

                for item in items:
                    wid = str(item.get("id", ""))
                    if not wid or wid in downloaded_ids or wid in seen_in_cat:
                        continue
                    if is_valid_candidate(item, min_width, min_height, min_favorites):
                        item["source"] = "wallhaven"
                        seen_in_cat.add(wid)
                        candidates.append(item)
                        if len(candidates) >= limit:
                            break

                last_page = int(result.get("meta", {}).get("last_page", 1))
                if page >= last_page:
                    break
                time.sleep(1.4)

    candidates.sort(key=lambda x: int(x.get("favorites", 0)), reverse=True)
    print(f"  -> 分类【{category_name}】共筛选出 {len(candidates)} 张高质量候选壁纸")
    return candidates[:limit]


def download_worker(
    client: WallpaperClient,
    item: Dict[str, Any],
    category_dir: Path,
    keep_original: bool,
    output_format: str,
) -> Tuple[str, bool, str]:
    wid = str(item["id"])
    url = item.get("path", "")
    favs = item.get("favorites", 0)
    prefix = "wpc" if item.get("source") == "wallpaperscraft" else "wh"
    if not url:
        return wid, False, "缺少图片链接"

    ext = "png" if output_format.lower() == "png" else "jpg"
    filename = f"{prefix}_{wid}_fav{favs}_{TARGET_WIDTH}x{TARGET_HEIGHT}.{ext}"
    save_path = category_dir / filename

    raw_bytes = client.download_bytes(url)
    if not raw_bytes:
        return wid, False, "下载失败"

    ok, info = process_and_save_image(
        raw_bytes=raw_bytes,
        save_path=save_path,
        keep_original=keep_original,
        output_format=output_format,
        do_remove_watermark=False,
    )
    return wid, ok, info


def import_from_urls_file(
    client: WallpaperClient,
    urls_file: Path,
    target_dir: Path,
    downloaded_ids: Set[str],
    keep_original: bool,
    output_format: str,
    do_remove_watermark: bool = True,
    referer: Optional[str] = "https://www.xiaohongshu.com/",
) -> Tuple[int, int]:
    """批量下载外部图片 URL（如小红书），可选自动去水印并适配 1320x2868。"""
    if not urls_file.exists():
        print(f"[错误] 找不到 URL 列表文件: {urls_file}")
        return 0, 0

    urls = [
        line.strip()
        for line in urls_file.read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.strip().startswith("#")
    ]
    if not urls:
        print("[提示] URL 列表为空。")
        return 0, 0

    target_dir.mkdir(parents=True, exist_ok=True)
    saved = 0
    failed = 0
    ext = "png" if output_format.lower() == "png" else "jpg"

    print(
        f"\n=== 正在处理外部链接 ({len(urls)} 条) -> 【{target_dir.name}】 (去水印={do_remove_watermark}) ==="
    )
    for idx, url in enumerate(urls, start=1):
        uid = "url_" + hashlib.md5(url.encode("utf-8")).hexdigest()[:10]
        if uid in downloaded_ids:
            print(f"  [{idx}/{len(urls)}] 已跳过(重复): {uid}")
            continue

        raw_bytes = client.download_bytes(url, referer=referer)
        if not raw_bytes:
            failed += 1
            print(f"  [{idx}/{len(urls)}] 下载失败: {url[:60]}...")
            continue

        try:
            with Image.open(io.BytesIO(raw_bytes)) as check_img:
                check_img = ImageOps.exif_transpose(check_img)
                if (
                    check_img.width < 540
                    or check_img.height < 900
                    or check_img.height <= check_img.width
                ):
                    print(
                        f"  [{idx}/{len(urls)}] 跳过非高清竖图 ({check_img.width}x{check_img.height})"
                    )
                    continue
        except Exception:
            failed += 1
            continue

        save_path = target_dir / f"xhs_{uid}_fav99_{TARGET_WIDTH}x{TARGET_HEIGHT}.{ext}"
        ok, info = process_and_save_image(
            raw_bytes=raw_bytes,
            save_path=save_path,
            keep_original=keep_original,
            output_format=output_format,
            do_remove_watermark=do_remove_watermark,
        )
        if ok:
            downloaded_ids.add(uid)
            saved += 1
            print(f"  [{idx}/{len(urls)}] 成功: {save_path.name} ({info})")
        else:
            failed += 1
            print(f"  [{idx}/{len(urls)}] 处理失败: {info}")

    return saved, failed


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "多源抓取御姐风格高颜值竖屏壁纸，支持 GitHub LaMa/OpenCV 自动去水印，"
            f"并适配 iPhone 17 Pro Max 分辨率 ({TARGET_WIDTH}x{TARGET_HEIGHT})。"
        )
    )
    parser.add_argument(
        "--sources",
        nargs="+",
        default=["wallpaperscraft", "wallhaven"],
        choices=["wallpaperscraft", "wallhaven"],
        help="启用的壁纸来源（默认同时抓取 WallpapersCraft + Wallhaven）",
    )
    parser.add_argument(
        "--categories",
        nargs="+",
        default=list(STYLE_PRESETS.keys()),
        choices=list(STYLE_PRESETS.keys()),
        help="要抓取的御姐风格分类",
    )
    parser.add_argument(
        "--per-category",
        type=int,
        default=25,
        help="每个分类本次新增下载数量（默认: 25）",
    )
    parser.add_argument(
        "--output",
        type=str,
        default="wallpapers_iphone17pm_yujie",
        help="壁纸保存根目录",
    )
    parser.add_argument(
        "--sort",
        type=str,
        default="favorites",
        choices=["favorites", "toplist", "views", "relevance"],
        help="Wallhaven 排序方式",
    )
    parser.add_argument(
        "--min-favorites",
        type=int,
        default=3,
        help="Wallhaven 最低收藏数门槛",
    )
    parser.add_argument(
        "--strict-size",
        action="store_true",
        help=f"仅抓取原生分辨率 >= {TARGET_WIDTH}x{TARGET_HEIGHT} 的原图",
    )
    parser.add_argument(
        "--keep-original",
        action="store_true",
        help="保留原图尺寸，不裁剪缩放为 1320x2868",
    )
    parser.add_argument(
        "--format",
        type=str,
        default="jpg",
        choices=["jpg", "png"],
        help="保存格式",
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=5,
        help="并发下载线程数（默认: 5）",
    )
    parser.add_argument(
        "--max-pages",
        type=int,
        default=3,
        help="每个关键词/分类最多翻页数（默认: 3）",
    )
    parser.add_argument(
        "--api-key",
        type=str,
        default=None,
        help="可选 Wallhaven API Key",
    )
    parser.add_argument(
        "--urls-file",
        type=str,
        default=None,
        help="从外部文本文件批量导入图片链接（如小红书高清图）",
    )
    parser.add_argument(
        "--import-category",
        type=str,
        default="小红书御姐精选",
        help="外部导入保存子目录名",
    )
    parser.add_argument(
        "--remove-watermark",
        action="store_true",
        help="对导入的图片自动运行角落去水印（LaMa / OpenCV）",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()

    output_dir = Path(args.output).resolve()
    history_file = output_dir / ".downloaded_ids.json"
    downloaded_ids = load_history(history_file)

    client = WallpaperClient(api_key=args.api_key)

    if args.urls_file:
        saved, failed = import_from_urls_file(
            client=client,
            urls_file=Path(args.urls_file),
            target_dir=output_dir / args.import_category,
            downloaded_ids=downloaded_ids,
            keep_original=args.keep_original,
            output_format=args.format,
            do_remove_watermark=args.remove_watermark,
        )
        save_history(history_file, downloaded_ids)
        print(f"\n外部链接导入完成！成功: {saved} 张，失败: {failed} 张")
        return

    min_width = TARGET_WIDTH if args.strict_size else 1080
    min_height = TARGET_HEIGHT if args.strict_size else 1920

    print("=" * 66)
    print("  iPhone 17 Pro Max 御姐风格壁纸多源抓取工具 v2")
    print(f"  数据来源:   {', '.join(args.sources)}")
    print(f"  目标分辨率: {TARGET_WIDTH} x {TARGET_HEIGHT} px")
    print(f"  保存目录:   {output_dir}")
    print(f"  本次增量:   每类 {args.per_category} 张")
    print("=" * 66)

    total_saved = 0
    total_failed = 0

    try:
        for cat_name in args.categories:
            preset = STYLE_PRESETS[cat_name]
            candidates = collect_candidates_for_category(
                client=client,
                category_name=cat_name,
                config=preset,
                limit=args.per_category,
                downloaded_ids=downloaded_ids,
                sources=args.sources,
                min_width=min_width,
                min_height=min_height,
                min_favorites=args.min_favorites,
                sorting=args.sort,
                max_pages_per_query=args.max_pages,
            )

            if not candidates:
                print(f"  [提示] 分类【{cat_name}】暂无新的符合条件的壁纸。")
                continue

            cat_dir = output_dir / cat_name
            cat_dir.mkdir(parents=True, exist_ok=True)

            print(f"  开始下载【{cat_name}】({len(candidates)} 张)...")
            with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
                futures = [
                    pool.submit(
                        download_worker,
                        client,
                        item,
                        cat_dir,
                        args.keep_original,
                        args.format,
                    )
                    for item in candidates
                ]
                for idx, future in enumerate(as_completed(futures), start=1):
                    wid, ok, info = future.result()
                    if ok:
                        downloaded_ids.add(wid)
                        total_saved += 1
                        if idx % 5 == 0 or idx == len(candidates):
                            print(f"    [{idx}/{len(candidates)}] 最新成功: {wid} ({info})")
                    else:
                        total_failed += 1

            save_history(history_file, downloaded_ids)

    except KeyboardInterrupt:
        print("\n[中断] 用户手动停止，已保存下载记录。")
        save_history(history_file, downloaded_ids)
        sys.exit(0)

    print("\n" + "=" * 66)
    print(f"  本轮抓取完成！新增成功: {total_saved} 张，失败: {total_failed} 张")
    print(f"  累计历史已抓取: {len(downloaded_ids)} 张")
    print("=" * 66)


if __name__ == "__main__":
    main()
