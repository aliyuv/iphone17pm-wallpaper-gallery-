# 静物集 · iPhone 17 Pro Max 专属壁纸画廊

专为 **iPhone 17 Pro Max（1320 × 2868）** 打造的 React + Motion 极简杂志风壁纸画廊，附带多源 Python 自动抓取与去水印工具链。

## 项目亮点

- **精准适配 1320 × 2868**：全库 285 张精选壁纸（涵盖全网高赞精选、小红书御姐精选、暗夜玫瑰与复古油画、清冷暗黑高级感、法式慵懒与电影感、清冷月光与氛围夜景、高冷御姐艺术插画、黑金极简 OLED 质感）。
- **精选推荐 + 分页浏览**：默认进入「精选推荐」（均衡甄选 20 张 + 一键换一批），全库支持清晰分页与收藏夹持久化。
- **手机端一键保存原图**：支持真实 iPhone 17 Pro Max 灵动岛锁屏试装、iOS 原生菜单一键「存储图像」与纯净长按保存模式。
- **Python 多源抓取 + 去水印工具链**（位于 `scraper/`）：支持 WallpapersCraft、Wallhaven 与小红书图片导入，集成 GitHub 开源 LaMa (`simple-lama-inpainting` / `IOPaint`) 与 OpenCV 自动角落去水印。

## 本地运行

```bash
npm install
npm run dev
```

## 同步新壁纸

```bash
cd scraper
pip install -r requirements.txt
python scrape_wallpapers.py --per-category 20
python ../scripts/sync_wallpapers.py
```
