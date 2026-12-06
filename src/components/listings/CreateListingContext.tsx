"use client";

/**
 * Shared draft state for the Create Listing wizard.
 * Mounted by the /listings/new layout so the draft survives client-side
 * navigation between steps (component unmounts don't wipe it).
 *
 * Video preview object URLs are created here and revoked on removal to
 * avoid leaking memory while the wizard is open.
 */

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { deleteListingMedia } from "@/lib/listing-media";
import type {
  CreateListingDraft,
  DiscoveryRadiusKm,
  ListingCondition,
  ListingImageDraft,
  ListingLocationDraft,
  ListingMediaMode,
  ListingType,
  ListingVideoDraft,
  LocationMethod,
  ServicePricingType,
} from "@/types/listing";

interface CreateListingContextValue {
  draft: CreateListingDraft;
  setType: (type: ListingType) => void;
  /**
   * Sets the media format. Returns false when the draft already carries
   * uploaded media of the other format — the caller must confirm clearing
   * it via {@link switchMediaMode}.
   */
  setMediaMode: (mode: ListingMediaMode) => boolean;
  /** Confirms a format switch — clears incompatible media (and revokes
      their preview URLs) then sets the mode. */
  switchMediaMode: (mode: ListingMediaMode) => void;
  /** Stores the Screen 2 category selection (id + display name). */
  setCategory: (categoryId: string | null, categoryName?: string | null) => void;
  /** Appends a validated video to the list (max enforced by Screen 3). */
  addVideo: (video: ListingVideoDraft) => void;
  /** Patches one video by id — revokes a replaced preview object URL. */
  updateVideo: (
    videoId: string,
    update: Partial<ListingVideoDraft>,
  ) => void;
  /** Removes a video by id and revokes its preview object URL. */
  removeVideo: (videoId: string) => void;
  /** Moves a video one position left/right; index 0 is the primary video. */
  moveVideo: (videoId: string, direction: "left" | "right") => void;
  /** Moves a video to an absolute index — index 0 = Set as primary. */
  moveVideoToIndex: (videoId: string, targetIndex: number) => void;
  /** Appends a validated image to the list (max enforced by the media step). */
  addImage: (image: ListingImageDraft) => void;
  /** Patches one image by id — revokes a replaced preview object URL. */
  updateImage: (
    imageId: string,
    update: Partial<ListingImageDraft>,
  ) => void;
  /** Removes an image by id and revokes its preview object URL. */
  removeImage: (imageId: string) => void;
  /** Moves an image one position left/right; index 0 is the cover image. */
  moveImage: (imageId: string, direction: "left" | "right") => void;
  /** Stores the Screen 4 title/description on every keystroke. */
  setDetails: (title: string, description: string) => void;
  /** Stores the backend listing ID after draft creation. */
  setListingId: (id: string) => void;
  /** Stores the Screen 5 pricing fields. */
  setPricing: (pricing: {
    price: string;
    currency: string;
    condition: ListingCondition | null;
    negotiable: boolean;
    servicePricingType: ServicePricingType | null;
  }) => void;
  /** Stores the Screen 6 location fields. */
  setLocation: (location: {
    locationMethod: LocationMethod;
    location: ListingLocationDraft | null;
    discoveryRadiusKm: DiscoveryRadiusKm;
  }) => void;
  /** Clears the whole draft — used to start a fresh listing after publish. */
  resetDraft: () => void;
}

const CreateListingContext = createContext<CreateListingContextValue | null>(
  null,
);

export function CreateListingProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<CreateListingDraft>({
    type: "PRODUCT",
    categoryId: null,
    categoryName: null,
    videos: [],
    mediaMode: "VIDEO",
    images: [],
    title: "",
    description: "",
    listingId: null,
    price: "",
    currency: "NGN",
    condition: null,
    negotiable: false,
    servicePricingType: null,
    locationMethod: null,
    location: null,
    discoveryRadiusKm: null,
  });

  const setType = useCallback((type: ListingType) => {
    // Category validity depends on type — switching types clears it.
    setDraft((d) =>
      d.type === type ? d : { ...d, type, categoryId: null, categoryName: null },
    );
  }, []);

  const setMediaMode = useCallback(
    (mode: ListingMediaMode): boolean => {
      if (draft.mediaMode === mode) return true;
      const hasBlockingMedia =
        (mode === "IMAGE" && draft.videos.length > 0) ||
        (mode === "VIDEO" && draft.images.length > 0);
      if (hasBlockingMedia) return false;
      setDraft((d) => ({ ...d, mediaMode: mode }));
      return true;
    },
    [draft.mediaMode, draft.videos.length, draft.images.length],
  );

  const switchMediaMode = useCallback((mode: ListingMediaMode) => {
    // Media format is locked on the backend at listing creation — a row
    // created as VIDEO can never accept images. If the draft was already
    // persisted, its incompatible uploaded media is removed server-side
    // (best-effort) and the listingId is detached so the next upload
    // creates a fresh draft in the new mode. The abandoned row is no
    // different from a wizard draft left mid-creation.
    const staleVideos = mode === "IMAGE" ? draft.videos : [];
    const staleImages = mode === "VIDEO" ? draft.images : [];
    const staleIds = [
      ...staleVideos.map((m) => m.uploadedVideoId),
      ...staleImages.map((m) => m.uploadedImageId),
    ].filter((id): id is string => Boolean(id));
    if (draft.listingId) {
      for (const mediaId of staleIds) {
        void deleteListingMedia(draft.listingId, mediaId).catch(() => {
          // Best-effort — orphaned draft rows hold no stale media refs.
        });
      }
    }
    setDraft((d) => {
      if (d.mediaMode === mode) return d;
      // Switching formats discards the incompatible side — the caller
      // obtained confirmation first. Preview URLs are revoked here.
      if (mode === "IMAGE") {
        for (const v of d.videos) {
          if (v.previewUrl) URL.revokeObjectURL(v.previewUrl);
        }
        return { ...d, mediaMode: mode, videos: [], listingId: null };
      }
      for (const i of d.images) {
        if (i.previewUrl) URL.revokeObjectURL(i.previewUrl);
      }
      return { ...d, mediaMode: mode, images: [], listingId: null };
    });
  }, [draft.listingId, draft.videos, draft.images]);

  const setCategory = useCallback(
    (categoryId: string | null, categoryName: string | null = null) => {
      setDraft((d) => ({ ...d, categoryId, categoryName }));
    },
    [],
  );

  const addVideo = useCallback((video: ListingVideoDraft) => {
    setDraft((d) => ({ ...d, videos: [...d.videos, video] }));
  }, []);

  const updateVideo = useCallback(
    (videoId: string, update: Partial<ListingVideoDraft>) => {
      setDraft((d) => ({
        ...d,
        videos: d.videos.map((v) => {
          if (v.id !== videoId) return v;
          // Replacing the file invalidates the old preview — free it.
          if (
            update.previewUrl &&
            v.previewUrl &&
            v.previewUrl !== update.previewUrl
          ) {
            URL.revokeObjectURL(v.previewUrl);
          }
          return { ...v, ...update };
        }),
      }));
    },
    [],
  );

  const removeVideo = useCallback((videoId: string) => {
    setDraft((d) => {
      const target = d.videos.find((v) => v.id === videoId);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return { ...d, videos: d.videos.filter((v) => v.id !== videoId) };
    });
  }, []);

  const moveVideo = useCallback(
    (videoId: string, direction: "left" | "right") => {
      setDraft((d) => {
        const index = d.videos.findIndex((v) => v.id === videoId);
        const target = direction === "left" ? index - 1 : index + 1;
        if (index === -1 || target < 0 || target >= d.videos.length) return d;
        const videos = [...d.videos];
        [videos[index], videos[target]] = [videos[target], videos[index]];
        return { ...d, videos };
      });
    },
    [],
  );

  const moveVideoToIndex = useCallback(
    (videoId: string, targetIndex: number) => {
      setDraft((d) => {
        const index = d.videos.findIndex((v) => v.id === videoId);
        if (
          index === -1 ||
          targetIndex < 0 ||
          targetIndex >= d.videos.length ||
          index === targetIndex
        )
          return d;
        const videos = [...d.videos];
        const [item] = videos.splice(index, 1);
        videos.splice(targetIndex, 0, item);
        return { ...d, videos };
      });
    },
    [],
  );

  const addImage = useCallback((image: ListingImageDraft) => {
    setDraft((d) => ({ ...d, images: [...d.images, image] }));
  }, []);

  const updateImage = useCallback(
    (imageId: string, update: Partial<ListingImageDraft>) => {
      setDraft((d) => ({
        ...d,
        images: d.images.map((i) => {
          if (i.id !== imageId) return i;
          if (
            update.previewUrl &&
            i.previewUrl &&
            i.previewUrl !== update.previewUrl
          ) {
            URL.revokeObjectURL(i.previewUrl);
          }
          return { ...i, ...update };
        }),
      }));
    },
    [],
  );

  const removeImage = useCallback((imageId: string) => {
    setDraft((d) => {
      const target = d.images.find((i) => i.id === imageId);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return { ...d, images: d.images.filter((i) => i.id !== imageId) };
    });
  }, []);

  const moveImage = useCallback(
    (imageId: string, direction: "left" | "right") => {
      setDraft((d) => {
        const index = d.images.findIndex((i) => i.id === imageId);
        const target = direction === "left" ? index - 1 : index + 1;
        if (index === -1 || target < 0 || target >= d.images.length) return d;
        const images = [...d.images];
        [images[index], images[target]] = [images[target], images[index]];
        return { ...d, images };
      });
    },
    [],
  );

  const setDetails = useCallback((title: string, description: string) => {
    setDraft((d) => ({ ...d, title, description }));
  }, []);

  const setListingId = useCallback((listingId: string) => {
    setDraft((d) => ({ ...d, listingId }));
  }, []);

  const setPricing = useCallback(
    (pricing: {
      price: string;
      currency: string;
      condition: ListingCondition | null;
      negotiable: boolean;
      servicePricingType: ServicePricingType | null;
    }) => {
      setDraft((d) => ({ ...d, ...pricing }));
    },
    [],
  );

  const setLocation = useCallback(
    (locationData: {
      locationMethod: LocationMethod;
      location: ListingLocationDraft | null;
      discoveryRadiusKm: DiscoveryRadiusKm;
    }) => {
      setDraft((d) => ({ ...d, ...locationData }));
    },
    [],
  );

  /** Fresh wizard state — revokes every media preview object URL. */
  const resetDraft = useCallback(() => {
    setDraft((d) => {
      for (const v of d.videos) {
        if (v.previewUrl) URL.revokeObjectURL(v.previewUrl);
      }
      for (const i of d.images) {
        if (i.previewUrl) URL.revokeObjectURL(i.previewUrl);
      }
      return {
        type: "PRODUCT",
        categoryId: null,
        categoryName: null,
        videos: [],
        mediaMode: "VIDEO",
        images: [],
        title: "",
        description: "",
        listingId: null,
        price: "",
        currency: "NGN",
        condition: null,
        negotiable: false,
        servicePricingType: null,
        locationMethod: null,
        location: null,
        discoveryRadiusKm: null,
      };
    });
  }, []);

  return (
    <CreateListingContext.Provider
      value={{
        draft,
        setType,
        setMediaMode,
        switchMediaMode,
        setCategory,
        addVideo,
        updateVideo,
        removeVideo,
        moveVideo,
        moveVideoToIndex,
        addImage,
        updateImage,
        removeImage,
        moveImage,
        setDetails,
        setListingId,
        setPricing,
        setLocation,
        resetDraft,
      }}
    >
      {children}
    </CreateListingContext.Provider>
  );
}

export function useCreateListing(): CreateListingContextValue {
  const ctx = useContext(CreateListingContext);
  if (!ctx) {
    throw new Error(
      "useCreateListing must be used within <CreateListingProvider>",
    );
  }
  return ctx;
}
