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
import type {
  CreateListingDraft,
  DiscoveryRadiusKm,
  ListingCondition,
  ListingLocationDraft,
  ListingType,
  ListingVideoDraft,
  LocationMethod,
  ServicePricingType,
} from "@/types/listing";

interface CreateListingContextValue {
  draft: CreateListingDraft;
  setType: (type: ListingType) => void;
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

  /** Fresh wizard state — revokes every video preview object URL. */
  const resetDraft = useCallback(() => {
    setDraft((d) => {
      for (const v of d.videos) {
        if (v.previewUrl) URL.revokeObjectURL(v.previewUrl);
      }
      return {
        type: "PRODUCT",
        categoryId: null,
        categoryName: null,
        videos: [],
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
        setCategory,
        addVideo,
        updateVideo,
        removeVideo,
        moveVideo,
        moveVideoToIndex,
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
