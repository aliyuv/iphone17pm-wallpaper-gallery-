import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Grid2X2,
  Grid3X3,
  Heart,
  Moon,
  RefreshCw,
  Sun,
} from 'lucide-react';
import wallpapersData from './data/wallpapers.json';
import type { Wallpaper } from './types';
import { WallpaperCard } from './components/WallpaperCard';
import { WallpaperLightbox } from './components/WallpaperLightbox';

const ALL_WALLPAPERS = wallpapersData as Wallpaper[];
const FAVORITES_STORAGE_KEY = 'jingwu_yujie_favorites_v2';
const PAGE_SIZE = 20;
const RECOMMENDED_COUNT = 20;

/**
 * 从各分类中均衡挑选最高人气/口碑的精品壁纸，按批次轮换，
 * 让用户在打开画廊的第一眼就能看到最耐看的 20 张，不会看花眼。
 */
function pickCuratedBatch(all: Wallpaper[], batchIndex: number, count: number): Wallpaper[] {
  const byCategory = new Map<string, Wallpaper[]>();
  for (const wp of all) {
    const list = byCategory.get(wp.category) ?? [];
    list.push(wp);
    byCategory.set(wp.category, list);
  }

  // 每个分类按收藏/热度从高到低排序
  const orderedGroups: Wallpaper[][] = [];
  const preferredOrder = [
    '全网高赞精选',
    '小红书御姐精选',
    '暗夜玫瑰与复古油画',
    '清冷暗黑高级感',
    '法式慵懒与电影感',
    '清冷月光与氛围夜景',
    '高冷御姐艺术插画',
    '黑金极简OLED质感',
  ];

  const addedCats = new Set<string>();
  for (const cat of preferredOrder) {
    const list = byCategory.get(cat);
    if (list && list.length > 0) {
      orderedGroups.push([...list].sort((a, b) => b.favorites - a.favorites));
      addedCats.add(cat);
    }
  }
  for (const [cat, list] of byCategory.entries()) {
    if (!addedCats.has(cat) && list.length > 0) {
      orderedGroups.push([...list].sort((a, b) => b.favorites - a.favorites));
    }
  }

  if (orderedGroups.length === 0) return [];

  const result: Wallpaper[] = [];
  const usedIds = new Set<string>();
  let round = 0;

  // 每换一批，在各分类内向后偏移 2 位（循环取模），保证每批都新且均为高分图
  const stride = batchIndex * 2;

  while (result.length < count && round < 40) {
    let progressed = false;
    for (const group of orderedGroups) {
      if (result.length >= count) break;
      if (group.length === 0) continue;
      const idx = (stride + round) % group.length;
      const candidate = group[idx];
      if (candidate && !usedIds.has(candidate.id)) {
        usedIds.add(candidate.id);
        result.push(candidate);
        progressed = true;
      }
    }
    if (!progressed) break;
    round += 1;
  }

  return result;
}

export default function App() {
  const [activeCategory, setActiveCategory] = useState<string>('精选推荐');
  const [recommendBatch, setRecommendBatch] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedWallpaper, setSelectedWallpaper] = useState<Wallpaper | null>(null);
  const [compactGrid, setCompactGrid] = useState<boolean>(false);
  const [darkTheme, setDarkTheme] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const galleryTopRef = useRef<HTMLDivElement | null>(null);

  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(FAVORITES_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favoriteIds));
    } catch {
      // ignore storage errors
    }
  }, [favoriteIds]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(timer);
  }, [toast]);

  const recommendedWallpapers = useMemo(
    () => pickCuratedBatch(ALL_WALLPAPERS, recommendBatch, RECOMMENDED_COUNT),
    [recommendBatch]
  );

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const wp of ALL_WALLPAPERS) {
      counts.set(wp.category, (counts.get(wp.category) ?? 0) + 1);
    }

    const priorityCats = ['全网高赞精选', '小红书御姐精选'];
    const orderedEntries: { name: string; count: number }[] = [];
    for (const c of priorityCats) {
      if (counts.has(c)) {
        orderedEntries.push({ name: c, count: counts.get(c)! });
        counts.delete(c);
      }
    }
    for (const [name, count] of counts.entries()) {
      orderedEntries.push({ name, count });
    }

    return [
      { name: '精选推荐', count: recommendedWallpapers.length },
      { name: '全部', count: ALL_WALLPAPERS.length },
      ...orderedEntries,
      { name: '我的收藏', count: favoriteIds.length },
    ];
  }, [favoriteIds.length, recommendedWallpapers.length]);

  const filteredWallpapers = useMemo(() => {
    if (activeCategory === '精选推荐') return recommendedWallpapers;
    if (activeCategory === '全部') return ALL_WALLPAPERS;
    if (activeCategory === '我的收藏') {
      const favSet = new Set(favoriteIds);
      return ALL_WALLPAPERS.filter((w) => favSet.has(w.id));
    }
    return ALL_WALLPAPERS.filter((w) => w.category === activeCategory);
  }, [activeCategory, favoriteIds, recommendedWallpapers]);

  const totalPages = Math.max(1, Math.ceil(filteredWallpapers.length / PAGE_SIZE));

  useEffect(() => {
    setCurrentPage(1);
  }, [activeCategory]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedWallpapers = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredWallpapers.slice(start, start + PAGE_SIZE);
  }, [filteredWallpapers, currentPage]);

  const handlePageChange = (nextPage: number) => {
    if (nextPage < 1 || nextPage > totalPages || nextPage === currentPage) return;
    setCurrentPage(nextPage);
    galleryTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleRefreshRecommend = () => {
    setRecommendBatch((prev) => prev + 1);
    setToast('已为你换上一批精选壁纸');
  };

  const toggleFavorite = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setFavoriteIds((prev) => {
      const exists = prev.includes(id);
      setToast(exists ? '已取消收藏' : '已加入我的收藏');
      return exists ? prev.filter((item) => item !== id) : [...prev, id];
    });
  };

  const pageNumbers = useMemo(() => {
    const pages: (number | '...')[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (currentPage > 3) pages.push('...');
      const start = Math.max(2, currentPage - 1);
      const end = Math.min(totalPages - 1, currentPage + 1);
      for (let i = start; i <= end; i++) pages.push(i);
      if (currentPage < totalPages - 2) pages.push('...');
      pages.push(totalPages);
    }
    return pages;
  }, [currentPage, totalPages]);

  const gridClass = compactGrid
    ? 'grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 sm:gap-5'
    : 'grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-6';

  return (
    <div
      className={`min-h-dvh transition-colors duration-300 ${
        darkTheme
          ? 'bg-[#111110] text-[#edeae4]'
          : 'bg-[#f6f4f0] text-[#1a1918]'
      }`}
    >
      {/* 极简法式杂志风顶栏 */}
      <header
        className={`border-b transition-colors duration-300 ${
          darkTheme ? 'border-white/[0.08]' : 'border-[#e6e1d9]'
        }`}
      >
        <div className="mx-auto flex max-w-[1380px] items-center justify-between px-4 py-5 sm:px-8 sm:py-6">
          <div className="flex items-baseline gap-3.5">
            <h1 className="font-editorial text-2xl font-medium tracking-[0.06em] sm:text-[28px]">
              静物集
            </h1>
            <span
              className={`hidden text-[11px] tracking-[0.14em] uppercase sm:inline ${
                darkTheme ? 'text-[#8c877f]' : 'text-[#8c857b]'
              }`}
            >
              iPhone 17 Pro Max · 1320×2868
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() =>
                setActiveCategory((c) => (c === '我的收藏' ? '精选推荐' : '我的收藏'))
              }
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition ${
                activeCategory === '我的收藏'
                  ? darkTheme
                    ? 'bg-[#edeae4] text-[#141312]'
                    : 'bg-[#1a1918] text-[#f6f4f0]'
                  : darkTheme
                  ? 'text-[#c9c4bc] hover:bg-white/[0.06]'
                  : 'text-[#544f49] hover:bg-black/[0.04]'
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 ${
                  favoriteIds.length > 0 && activeCategory !== '我的收藏'
                    ? 'fill-[#9e3b4d] text-[#9e3b4d]'
                    : ''
                }`}
                strokeWidth={1.7}
              />
              <span>收藏</span>
              <span className="opacity-70">{favoriteIds.length}</span>
            </button>

            <button
              type="button"
              onClick={() => setCompactGrid((v) => !v)}
              aria-label="切换视图密度"
              title={compactGrid ? '切回大图视图' : '切换紧凑视图'}
              className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                darkTheme
                  ? 'text-[#b8b3aa] hover:bg-white/[0.06] hover:text-white'
                  : 'text-[#5e5851] hover:bg-black/[0.04] hover:text-[#1a1918]'
              }`}
            >
              {compactGrid ? (
                <Grid2X2 className="h-4 w-4" strokeWidth={1.6} />
              ) : (
                <Grid3X3 className="h-4 w-4" strokeWidth={1.6} />
              )}
            </button>

            <button
              type="button"
              onClick={() => setDarkTheme((v) => !v)}
              aria-label="切换明暗主题"
              title={darkTheme ? '切换为画廊白纸' : '切换为暗夜浏览'}
              className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                darkTheme
                  ? 'text-[#b8b3aa] hover:bg-white/[0.06] hover:text-white'
                  : 'text-[#5e5851] hover:bg-black/[0.04] hover:text-[#1a1918]'
              }`}
            >
              {darkTheme ? (
                <Sun className="h-4 w-4" strokeWidth={1.6} />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={1.6} />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* 吸顶下划线式分类栏 */}
      <nav
        ref={galleryTopRef}
        aria-label="壁纸分类"
        className={`sticky top-0 z-30 border-b backdrop-blur-md transition-colors duration-300 ${
          darkTheme
            ? 'border-white/[0.08] bg-[#111110]/90'
            : 'border-[#e6e1d9] bg-[#f6f4f0]/92'
        }`}
      >
        <div className="mx-auto flex max-w-[1380px] items-center gap-6 overflow-x-auto px-4 no-scrollbar sm:gap-8 sm:px-8">
          {categories.map((cat) => {
            const isActive = activeCategory === cat.name;
            return (
              <button
                key={cat.name}
                type="button"
                onClick={() => setActiveCategory(cat.name)}
                className={`relative shrink-0 py-3.5 text-[13px] tracking-wide transition-colors ${
                  isActive
                    ? darkTheme
                      ? 'font-medium text-white'
                      : 'font-medium text-[#1a1918]'
                    : darkTheme
                    ? 'text-[#87827a] hover:text-[#d6d2cb]'
                    : 'text-[#857e75] hover:text-[#1a1918]'
                }`}
              >
                <span className="flex items-baseline gap-1.5">
                  <span>{cat.name}</span>
                  <span className="font-editorial text-[11px] italic opacity-65">
                    {cat.count}
                  </span>
                </span>
                {isActive && (
                  <motion.span
                    layoutId="editorialTabUnderline"
                    transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                    className={`absolute inset-x-0 bottom-0 h-[1.5px] ${
                      darkTheme ? 'bg-[#edeae4]' : 'bg-[#1a1918]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* 画廊主体 */}
      <main className="mx-auto max-w-[1380px] px-4 pb-20 pt-6 sm:px-8 sm:pt-8">
        {/* 简洁目录信息行 + 推荐换一批 */}
        <div
          className={`mb-5 flex flex-wrap items-center justify-between gap-3 text-xs ${
            darkTheme ? 'text-[#847f77]' : 'text-[#8a837a]'
          }`}
        >
          {activeCategory === '精选推荐' ? (
            <span>
              为你从 <strong className={darkTheme ? 'text-[#edeae4]' : 'text-[#1a1918]'}>{ALL_WALLPAPERS.length}</strong> 张壁纸中甄选出最耐看的{' '}
              <strong className={darkTheme ? 'text-[#edeae4]' : 'text-[#1a1918]'}>{filteredWallpapers.length}</strong> 张，避免看花眼
            </span>
          ) : (
            <span>
              共 <strong className={darkTheme ? 'text-[#edeae4]' : 'text-[#1a1918]'}>{filteredWallpapers.length}</strong> 张壁纸 · 第 {currentPage} / {totalPages} 页
            </span>
          )}

          {activeCategory === '精选推荐' ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={handleRefreshRecommend}
              className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                darkTheme
                  ? 'border-white/15 text-[#edeae4] hover:border-white/40 hover:bg-white/[0.04]'
                  : 'border-[#d8d2c8] text-[#2c2a27] hover:border-[#1a1918] hover:bg-black/[0.03]'
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.6} />
              <span>换一批推荐</span>
            </motion.button>
          ) : (
            <span className="hidden sm:inline">点击任意壁纸预览锁屏效果并保存原图</span>
          )}
        </div>

        {paginatedWallpapers.length === 0 ? (
          <div
            className={`flex flex-col items-center justify-center rounded-2xl border py-24 text-center ${
              darkTheme ? 'border-white/[0.08]' : 'border-[#e6e1d9]'
            }`}
          >
            <Heart className="h-8 w-8 opacity-25" strokeWidth={1.4} />
            <p className="mt-4 font-editorial text-xl">暂未收藏壁纸</p>
            <p className="mt-1 text-xs opacity-55">
              点击壁纸右上角的爱心，即可收进你的私藏列表
            </p>
            <button
              type="button"
              onClick={() => setActiveCategory('精选推荐')}
              className={`mt-6 rounded-full px-5 py-2 text-xs font-medium transition ${
                darkTheme
                  ? 'bg-[#edeae4] text-[#141312] hover:bg-white'
                  : 'bg-[#1a1918] text-[#f6f4f0] hover:bg-[#33312e]'
              }`}
            >
              去看精选推荐
            </button>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.section
              key={`${activeCategory}-${currentPage}-${recommendBatch}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24 }}
              className={`grid ${gridClass}`}
            >
              {paginatedWallpapers.map((wp, index) => (
                <WallpaperCard
                  key={wp.id}
                  wallpaper={wp}
                  index={index}
                  darkTheme={darkTheme}
                  isFavorite={favoriteIds.includes(wp.id)}
                  onToggleFavorite={toggleFavorite}
                  onSelect={setSelectedWallpaper}
                />
              ))}
            </motion.section>
          </AnimatePresence>
        )}

        {/* 精选推荐底部引导去“换一批”或“浏览全部” */}
        {activeCategory === '精选推荐' && (
          <div
            className={`mt-12 flex flex-wrap items-center justify-center gap-3 border-t pt-8 ${
              darkTheme ? 'border-white/[0.08]' : 'border-[#e6e1d9]'
            }`}
          >
            <button
              type="button"
              onClick={handleRefreshRecommend}
              className={`flex items-center gap-1.5 rounded-full border px-5 py-2.5 text-xs font-medium transition ${
                darkTheme
                  ? 'border-white/20 text-[#edeae4] hover:border-white/45'
                  : 'border-[#d8d2c8] text-[#1a1918] hover:border-[#1a1918]'
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.6} />
              <span>再换一批精选</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveCategory('全部')}
              className={`rounded-full px-5 py-2.5 text-xs font-medium transition ${
                darkTheme
                  ? 'bg-[#edeae4] text-[#141312] hover:bg-white'
                  : 'bg-[#1a1918] text-[#f6f4f0] hover:bg-[#33312e]'
              }`}
            >
              查看全部 {ALL_WALLPAPERS.length} 张壁纸
            </button>
          </div>
        )}

        {/* 分页导航栏 */}
        {totalPages > 1 && (
          <div
            className={`mt-12 flex flex-col items-center justify-between gap-4 border-t pt-8 sm:flex-row ${
              darkTheme ? 'border-white/[0.08]' : 'border-[#e6e1d9]'
            }`}
          >
            <p
              className={`text-xs ${
                darkTheme ? 'text-[#7f7a72]' : 'text-[#8a837a]'
              }`}
            >
              显示第 {(currentPage - 1) * PAGE_SIZE + 1} –{' '}
              {Math.min(currentPage * PAGE_SIZE, filteredWallpapers.length)} 张，共{' '}
              {filteredWallpapers.length} 张
            </p>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage <= 1}
                className={`flex h-9 items-center gap-1 rounded-full border px-3.5 text-xs transition disabled:opacity-30 ${
                  darkTheme
                    ? 'border-white/15 text-[#d8d4cd] hover:border-white/40'
                    : 'border-[#dcd6cc] text-[#3a3733] hover:border-[#1a1918]'
                }`}
              >
                <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.6} />
                <span>上一页</span>
              </button>

              <div className="flex items-center gap-1 px-1">
                {pageNumbers.map((page, i) =>
                  page === '...' ? (
                    <span key={`ellipsis-${i}`} className="px-1.5 text-xs opacity-45">
                      …
                    </span>
                  ) : (
                    <button
                      key={page}
                      type="button"
                      onClick={() => handlePageChange(page)}
                      className={`flex h-9 w-9 items-center justify-center rounded-full font-editorial text-sm transition ${
                        currentPage === page
                          ? darkTheme
                            ? 'bg-[#edeae4] font-medium text-[#141312]'
                            : 'bg-[#1a1918] font-medium text-[#f6f4f0]'
                          : darkTheme
                          ? 'text-[#9e9990] hover:bg-white/[0.06] hover:text-white'
                          : 'text-[#6e6860] hover:bg-black/[0.05] hover:text-[#1a1918]'
                      }`}
                    >
                      {String(page).padStart(2, '0')}
                    </button>
                  )
                )}
              </div>

              <button
                type="button"
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage >= totalPages}
                className={`flex h-9 items-center gap-1 rounded-full border px-3.5 text-xs transition disabled:opacity-30 ${
                  darkTheme
                    ? 'border-white/15 text-[#d8d4cd] hover:border-white/40'
                    : 'border-[#dcd6cc] text-[#3a3733] hover:border-[#1a1918]'
                }`}
              >
                <span>下一页</span>
                <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.6} />
              </button>
            </div>
          </div>
        )}
      </main>

      {/* 全屏锁屏预览 + 手机一键保存 */}
      <WallpaperLightbox
        wallpaper={selectedWallpaper}
        wallpapers={filteredWallpapers}
        isFavorite={selectedWallpaper ? favoriteIds.includes(selectedWallpaper.id) : false}
        onClose={() => setSelectedWallpaper(null)}
        onSelect={setSelectedWallpaper}
        onToggleFavorite={(id) => toggleFavorite(id)}
        onNotify={setToast}
      />

      {/* 极简轻柔提示 */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-[#1a1918]/92 px-5 py-2.5 text-xs tracking-wide text-[#f6f4f0] shadow-lg backdrop-blur-md"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
