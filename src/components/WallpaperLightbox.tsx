import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Flashlight,
  Heart,
  Smartphone,
  X,
} from 'lucide-react';
import type { Wallpaper } from '../types';

interface WallpaperLightboxProps {
  wallpaper: Wallpaper | null;
  wallpapers: Wallpaper[];
  isFavorite: boolean;
  onClose: () => void;
  onSelect: (wallpaper: Wallpaper) => void;
  onToggleFavorite: (id: string) => void;
  onNotify: (message: string) => void;
}

export const WallpaperLightbox: React.FC<WallpaperLightboxProps> = ({
  wallpaper,
  wallpapers,
  isFavorite,
  onClose,
  onSelect,
  onToggleFavorite,
  onNotify,
}) => {
  const [showLockScreen, setShowLockScreen] = useState(true);
  const [pureImageMode, setPureImageMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedDone, setSavedDone] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);

  const currentIndex = useMemo(() => {
    if (!wallpaper) return -1;
    return wallpapers.findIndex((w) => w.id === wallpaper.id);
  }, [wallpaper, wallpapers]);

  const nowText = useMemo(() => {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
    return {
      time: `${hours}:${minutes}`,
      date: `${now.getMonth() + 1}月${now.getDate()}日 ${weekdays[now.getDay()]}`,
    };
  }, [wallpaper?.id]);

  useEffect(() => {
    setImgLoaded(false);
    setSavedDone(false);
  }, [wallpaper?.id]);

  useEffect(() => {
    if (!wallpaper) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && currentIndex > 0) {
        onSelect(wallpapers[currentIndex - 1]);
      }
      if (e.key === 'ArrowRight' && currentIndex < wallpapers.length - 1) {
        onSelect(wallpapers[currentIndex + 1]);
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [wallpaper, currentIndex, wallpapers, onClose, onSelect]);

  const handlePrev = () => {
    if (currentIndex > 0) onSelect(wallpapers[currentIndex - 1]);
  };

  const handleNext = () => {
    if (currentIndex < wallpapers.length - 1) onSelect(wallpapers[currentIndex + 1]);
  };

  const handleSaveToPhone = async () => {
    if (!wallpaper || saving) return;
    setSaving(true);
    try {
      const response = await fetch(wallpaper.fullUrl);
      const blob = await response.blob();
      const file = new File([blob], wallpaper.downloadName, {
        type: blob.type || 'image/jpeg',
      });

      const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
      if (
        isMobile &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: wallpaper.title,
        });
        setSavedDone(true);
        onNotify('已调起手机菜单，点「存储图像」即可保存进相册');
      } else {
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = wallpaper.downloadName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
        setSavedDone(true);
        onNotify('已保存 1320×2868 无损原图');
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        window.open(wallpaper.fullUrl, '_blank');
        onNotify('已打开无损原图，长按图片即可存入相册');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {wallpaper && (
        <motion.div
          key="lightbox-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#141312]/95 p-4 backdrop-blur-xl sm:p-6"
        >
          {/* 顶部极简导航栏 */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-5xl items-center justify-between gap-3 pt-[env(safe-area-inset-top)] text-[#edeae4]"
          >
            <div className="flex items-center gap-3 text-xs">
              <span className="font-medium tracking-wide">{wallpaper.category}</span>
              <span className="text-white/30">·</span>
              <span className="font-editorial text-sm italic text-white/60">
                {String(currentIndex + 1).padStart(2, '0')} / {String(wallpapers.length).padStart(2, '0')}
              </span>
              <span className="hidden text-white/40 sm:inline">
                ({wallpaper.width} × {wallpaper.height})
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPureImageMode(false);
                  setShowLockScreen((v) => !v);
                }}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition ${
                  showLockScreen && !pureImageMode
                    ? 'border-[#edeae4] bg-[#edeae4] text-[#141312]'
                    : 'border-white/20 text-white/80 hover:border-white/40'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" strokeWidth={1.6} />
                <span>锁屏试装</span>
              </button>

              <button
                type="button"
                onClick={() => setPureImageMode((v) => !v)}
                className={`rounded-full border px-3 py-1.5 text-xs transition ${
                  pureImageMode
                    ? 'border-[#edeae4] bg-[#edeae4] text-[#141312]'
                    : 'border-white/20 text-white/80 hover:border-white/40'
                }`}
              >
                {pureImageMode ? '退出原图' : '长按原图'}
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="关闭"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 text-white/80 transition hover:border-white/50 hover:text-white"
              >
                <X className="h-4 w-4" strokeWidth={1.6} />
              </button>
            </div>
          </div>

          {/* 中央 iPhone 17 Pro Max 实机比例画框 */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative my-3 flex min-h-0 flex-1 w-full max-w-5xl items-center justify-center"
          >
            <button
              type="button"
              onClick={handlePrev}
              disabled={currentIndex <= 0}
              aria-label="上一张"
              className="absolute left-0 z-20 hidden h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white/75 transition hover:border-white/45 hover:text-white disabled:opacity-20 sm:flex"
            >
              <ChevronLeft className="h-5 w-5" strokeWidth={1.5} />
            </button>

            <motion.div
              key={wallpaper.id}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.16}
              onDragEnd={(_, info) => {
                if (info.offset.x > 60) handlePrev();
                else if (info.offset.x < -60) handleNext();
              }}
              className={`relative h-full max-h-[72dvh] aspect-[1320/2868] overflow-hidden select-none transition-all duration-300 ${
                pureImageMode
                  ? 'rounded-xl shadow-2xl'
                  : 'rounded-[36px] border-[3px] border-[#33312e] shadow-[0_24px_70px_rgba(0,0,0,0.7)]'
              }`}
              style={{ backgroundColor: wallpaper.dominantColor }}
            >
              <img
                src={wallpaper.fullUrl}
                alt={wallpaper.title}
                onLoad={() => setImgLoaded(true)}
                className={`h-full w-full object-cover transition-opacity duration-400 ${
                  imgLoaded ? 'opacity-100' : 'opacity-40'
                }`}
                style={{ WebkitTouchCallout: 'default' }}
              />

              <AnimatePresence>
                {showLockScreen && !pureImageMode && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between px-5 pb-3 pt-3.5"
                  >
                    <div className="flex w-full flex-col items-center">
                      <div className="h-[19px] w-[74px] rounded-full bg-black/95" />
                      <p className="mt-5 text-[12px] font-medium tracking-wide text-white/90 drop-shadow-[0_1px_5px_rgba(0,0,0,0.5)]">
                        {nowText.date}
                      </p>
                      <p className="mt-0.5 text-[54px] font-light leading-none tracking-tight text-white/95 drop-shadow-[0_2px_12px_rgba(0,0,0,0.5)] sm:text-[60px]">
                        {nowText.time}
                      </p>
                    </div>

                    <div className="flex w-full flex-col items-center gap-4">
                      <div className="flex w-full items-center justify-between px-4">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-black/35 backdrop-blur-md">
                          <Flashlight className="h-3.5 w-3.5 text-white/90" strokeWidth={1.6} />
                        </div>
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-black/35 backdrop-blur-md">
                          <Camera className="h-3.5 w-3.5 text-white/90" strokeWidth={1.6} />
                        </div>
                      </div>
                      <div className="h-1 w-24 rounded-full bg-white/80" />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>

            <button
              type="button"
              onClick={handleNext}
              disabled={currentIndex >= wallpapers.length - 1}
              aria-label="下一张"
              className="absolute right-0 z-20 hidden h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white/75 transition hover:border-white/45 hover:text-white disabled:opacity-20 sm:flex"
            >
              <ChevronRight className="h-5 w-5" strokeWidth={1.5} />
            </button>
          </div>

          {/* 底部保存操作 */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-md flex-col items-center gap-2 pb-[env(safe-area-inset-bottom)]"
          >
            <div className="flex w-full items-center gap-2.5">
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => onToggleFavorite(wallpaper.id)}
                className={`flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border px-4 text-xs font-medium transition ${
                  isFavorite
                    ? 'border-[#c25b6e] bg-[#9e3b4d]/25 text-[#f7c5ce]'
                    : 'border-white/20 text-white/85 hover:border-white/40'
                }`}
              >
                <Heart
                  className={`h-3.5 w-3.5 ${isFavorite ? 'fill-[#e8798a] text-[#e8798a]' : ''}`}
                  strokeWidth={1.8}
                />
                <span>{isFavorite ? '已收藏' : '收藏'}</span>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={handleSaveToPhone}
                disabled={saving}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#f6f4f0] px-5 text-xs font-medium tracking-wide text-[#1a1918] transition hover:bg-white disabled:opacity-60"
              >
                {savedDone ? (
                  <>
                    <Check className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>已准备好保存</span>
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5" strokeWidth={1.8} />
                    <span>{saving ? '正在准备无损原图…' : '保存原图到相册 · 1320×2868'}</span>
                  </>
                )}
              </motion.button>
            </div>

            <p className="text-center text-[11px] text-white/45">
              iPhone 点击「保存原图到相册」选「存储图像」，或切至「长按原图」直接长按保存
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
