#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
专业图片去水印模块（适配小红书等平台角落文字/Logo 水印）

技术方案（基于 GitHub 开源生态）:
  1. 优先使用 GitHub 开源 SOTA 深度学习修复模型 LaMa:
     - `simple-lama-inpainting` (https://github.com/enesmsahin/simple-lama-inpainting)
     - 与 `Sanster/IOPaint` (原 lama-cleaner) 同源的 LaMa (Large Mask Inpainting) 架构，
       可无痕重建水印遮挡区域的复杂背景纹理。
  2. 若当前环境未安装 PyTorch / LaMa 权重，自动降级为 OpenCV (`cv2.inpaint` Telea + 边缘检测精确掩码)
     进行快速局部无痕修复，确保开箱即用。

工作原理:
  - 针对小红书常见的「右下角 @小红书号 / 薯队长 Logo」或「左下角作者水印」区域，
    通过高对比度文字/亮暗边缘检测自动生成精确水印 Mask（仅覆盖水印像素，不破坏周围画面），
    再交给 LaMa / OpenCV 修复模型进行纹理补全。
"""

from __future__ import annotations

from pathlib import Path
from typing import Optional, Tuple

import numpy as np
from PIL import Image

try:
    import cv2  # type: ignore
except ImportError:
    cv2 = None  # type: ignore

_LAMA_INSTANCE = None
_LAMA_CHECKED = False


def _get_lama():
    """延迟加载 GitHub simple-lama-inpainting 模型（首次调用会自动下载权重）。"""
    global _LAMA_INSTANCE, _LAMA_CHECKED
    if _LAMA_CHECKED:
        return _LAMA_INSTANCE
    _LAMA_CHECKED = True
    try:
        from simple_lama_inpainting import SimpleLama  # type: ignore

        _LAMA_INSTANCE = SimpleLama()
        print("  [去水印引擎] 已启用 GitHub LaMa 深度学习修复模型 (simple-lama-inpainting)")
    except Exception:
        _LAMA_INSTANCE = None
    return _LAMA_INSTANCE


def detect_corner_watermark_mask(
    img_rgb: Image.Image,
    corner: str = "bottom-right",
    box_ratio: Tuple[float, float] = (0.34, 0.085),
) -> Tuple[Image.Image, bool]:
    """
    自动检测图片角落（默认右下角，小红书水印典型位置）的高对比度水印文字/Logo，
    返回 (二值 Mask 图像, 是否检测到明显水印)。
    """
    w, h = img_rgb.size
    arr = np.array(img_rgb)
    mask = np.zeros((h, w), dtype=np.uint8)

    bw = max(60, int(w * box_ratio[0]))
    bh = max(28, int(h * box_ratio[1]))

    if corner == "bottom-right":
        x1, y1, x2, y2 = w - bw, h - bh, w, h
    elif corner == "bottom-left":
        x1, y1, x2, y2 = 0, h - bh, bw, h
    elif corner == "bottom-bar":
        x1, y1, x2, y2 = 0, h - bh, w, h
    else:
        x1, y1, x2, y2 = w - bw, h - bh, w, h

    roi = arr[y1:y2, x1:x2]
    if roi.size == 0:
        return Image.fromarray(mask, mode="L"), False

    if cv2 is not None:
        gray = cv2.cvtColor(roi, cv2.COLOR_RGB2GRAY)
        # 使用顶帽 + 黑帽形态学运算提取亮色或暗色半透明水印文字
        kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (11, 11))
        tophat = cv2.morphologyEx(gray, cv2.MORPH_TOPHAT, kernel)
        blackhat = cv2.morphologyEx(gray, cv2.MORPH_BLACKHAT, kernel)
        combined = cv2.max(tophat, blackhat)

        # 自适应阈值筛选清晰的水印笔画
        _, thresh = cv2.threshold(combined, 28, 255, cv2.THRESH_BINARY)
        # 适度膨胀以完整覆盖半透明抗锯齿边缘
        dilate_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
        dilated = cv2.dilate(thresh, dilate_kernel, iterations=2)

        coverage = float(np.count_nonzero(dilated)) / float(dilated.size)
        # 水印通常占角落框的 1% ~ 55%；太小说明无水印，太大说明是正常复杂画面纹理
        if 0.01 <= coverage <= 0.58:
            mask[y1:y2, x1:x2] = dilated
            return Image.fromarray(mask, mode="L"), True
        return Image.fromarray(mask, mode="L"), False

    # 无 OpenCV 时的保守回退
    return Image.fromarray(mask, mode="L"), False


def remove_watermark(
    img: Image.Image,
    corner: str = "bottom-right",
    prefer_lama: bool = True,
) -> Tuple[Image.Image, bool, str]:
    """
    对输入 PIL Image 进行智能角落去水印。
    返回: (处理后的图像, 是否执行了修复, 使用的引擎名称)
    """
    rgb = img.convert("RGB")
    mask_img, found = detect_corner_watermark_mask(rgb, corner=corner)
    if not found:
        return rgb, False, "clean"

    if prefer_lama:
        lama = _get_lama()
        if lama is not None:
            try:
                result = lama(rgb, mask_img)
                return result.convert("RGB"), True, "LaMa(GitHub)"
            except Exception:
                pass

    if cv2 is not None:
        arr_bgr = cv2.cvtColor(np.array(rgb), cv2.COLOR_RGB2BGR)
        mask_arr = np.array(mask_img)
        repaired = cv2.inpaint(arr_bgr, mask_arr, inpaintRadius=5, flags=cv2.INPAINT_TELEA)
        repaired_rgb = cv2.cvtColor(repaired, cv2.COLOR_BGR2RGB)
        return Image.fromarray(repaired_rgb, mode="RGB"), True, "OpenCV-Telea"

    return rgb, False, "none"


def process_file(input_path: Path, output_path: Optional[Path] = None) -> None:
    target = output_path or input_path
    with Image.open(input_path) as im:
        cleaned, repaired, engine = remove_watermark(im)
        cleaned.save(target, quality=95)
        print(f"{input_path.name}: repaired={repaired} ({engine})")


if __name__ == "__main__":
    import sys

    if len(sys.argv) < 2:
        print("用法: python watermark_remover.py <图片路径> [输出路径]")
        sys.exit(1)
    src = Path(sys.argv[1])
    dst = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    process_file(src, dst)
