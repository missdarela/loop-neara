"use client";

import { useState } from "react";
import { FilmSlate, Image as ImageIcon } from "@phosphor-icons/react";
import { VideoPlayer } from "@/components/media/VideoPlayer";

export interface GalleryVideo {
  id: string;
  url: string;
  thumbnailUrl: string | null;
}

export interface GalleryImage {
  id: string;
  url: string;
  altText: string | null;
}

type MediaItem =
  | { kind: "video"; id: string; video: GalleryVideo }
  | { kind: "image"; id: string; image: GalleryImage };

/**
 * Listing media gallery — main viewer plus a thumbnail strip covering
 * ALL uploaded videos and images (previously only the first video was
 * shown). Videos keep their own controls; images render inline.
 */
export function ListingMediaGallery({
  videos,
  images,
}: {
  videos: GalleryVideo[];
  images: GalleryImage[];
}) {
  const items: MediaItem[] = [
    ...videos.map((v) => ({ kind: "video" as const, id: `v-${v.id}`, video: v })),
    ...images.map((i) => ({ kind: "image" as const, id: `i-${i.id}`, image: i })),
  ];
  const [activeId, setActiveId] = useState(items[0]?.id ?? null);
  const active = items.find((i) => i.id === activeId) ?? items[0] ?? null;

  if (!active) return null;

  return (
    <div className="mx-auto w-full max-w-[280px] md:mx-0 md:max-w-none">
      <div className="overflow-hidden rounded-3xl bg-black">
        {active.kind === "video" ? (
          <VideoPlayer
            key={active.video.id}
            src={active.video.url}
            poster={active.video.thumbnailUrl ?? undefined}
            controls
            eagerPreload
            containerClassName="aspect-[9/16] max-h-[72dvh]"
            className="h-full w-full object-contain"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- Cloudinary URL
          <img
            key={active.image.id}
            src={active.image.url}
            alt={active.image.altText ?? "Listing image"}
            className="max-h-[72dvh] w-full object-contain"
          />
        )}
      </div>

      {items.length > 1 && (
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
          {items.map((item) => {
            const isActive = item.id === active.id;
            const thumb =
              item.kind === "video"
                ? item.video.thumbnailUrl
                : item.image.url;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveId(item.id)}
                aria-label={item.kind === "video" ? "View video" : "View image"}
                className={`relative h-16 w-12 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                  isActive ? "border-accent" : "border-transparent opacity-70 hover:opacity-100"
                }`}
              >
                {thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element -- Cloudinary URL
                  <img
                    src={thumb}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center bg-surface-muted text-muted">
                    {item.kind === "video" ? (
                      <FilmSlate size={18} />
                    ) : (
                      <ImageIcon size={18} />
                    )}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
