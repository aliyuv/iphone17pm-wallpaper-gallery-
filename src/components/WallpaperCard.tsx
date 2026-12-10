import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Heart } from 'lucide-react';
import type { Wallpaper } from '../types';

interface WallpaperCardProps {
  wallpaper: Wallpaper;
  index: number;
  darkTheme: boolean;
  isFavorite: boolean;
  onToggleFavorite: (id: string, e: React.MouseEvent) => void;
  onSelect: (wallpaper: Wallpaper) => void;
}

export const WallpaperCard: React.FC<WallpaperCardProps> = ({
  wallpaper,
  index,
  darkTheme,
  isFavorite,
  onToggleFavorite,
  onSelect,
}) => {
  const [loaded, setLoaded] = useState(false);

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.36,
        delay: Math.min(index * 0.025, 0.25),
        ease: [0.22, 1, 0.36, 1],
      }}
      className="group flex flex-col"
    >
      {/* 纯净无遮挡画框：严格 1320:2868 iPhone 17 Pro Max 比例 */}
      <div
        onClick={() => onSelect(wallpaper)}
        className={`relative aspect-[1320/2868] w-full cursor-pointer overflow-hidden rounded-[14px] transition-all duration-300 ${
          darkTheme
            ? 'ring-1 ring-white/[0.08] group-hover:ring-white/25'
            : 'shadow-[0_4px_20px_rgba(26,25,24,0.06)] ring-1 ring-black/[0.05] group-hover:shadow-[0_14px_34px_rgba(26,25,24,0.13)]'
        }`}
        style={{ backgroundColor: wallpaper.dominantColor }}
      >
        <img
          src={wallpaper.thumbUrl}
          alt={wallpaper.title}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          className={`h-full w-full object-cover transition-all duration-700 ease-out group-hover:scale-[1.03] ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* 右上角极简收藏心形（平时隐去，悬停或已收藏时轻柔显现） */}
        <motion.button
          type="button"
          whileTap={{ scale: 0.85 }}
          onClick={(e) => onToggleFavorite(wallpaper.id, e)}
          aria-label={isFavorite ? '取消收藏' : '加入收藏'}
          className={`absolute right-2.5 top-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-md transition-all duration-200 ${
            isFavorite
              ? 'bg-white/90 text-[#9e3b4d] opacity-100 shadow-sm'
              : 'bg-black/30 text-white/90 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-black/50'
          }`}
        >
          <Heart
            className={`h-3.5 w-3.5 ${isFavorite ? 'fill-[#9e3b4d]' : ''}`}
            strokeWidth={1.8}
          />
        </motion.button>
      </div>

      {/* 画框下方克制标注：不遮挡画面，清晰明了 */}
      <div className="mt-2.5 flex items-baseline justify-between gap-2 px-0.5">
        <span
          className={`truncate text-[12px] tracking-wide ${
            darkTheme ? 'text-[#d8d4cd]' : 'text-[#2c2a27]'
          }`}
        >
          {wallpaper.category}
        </span>
        <span
          className={`shrink-0 font-editorial text-[12px] italic ${
            darkTheme ? 'text-[#7f7a72]' : 'text-[#969087]'
          }`}
        >
          {wallpaper.id.replace('wp_', 'No.')}
        </span>
      </div>
    </motion.article>
  );
};
