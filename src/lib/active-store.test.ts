/**
 * Store-selection wiring for listing creation — verifies the dashboard's
 * persisted active-store id reaches createListingDraft so a multi-store
 * vendor's drafts land on the store they actually selected.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./api", () => ({
  API_URL: "http://localhost:4000/api",
  apiRequest: vi.fn(async (_path: string, options?: { body?: unknown }) => ({
    __path: _path,
    __options: options,
  })),
  // Real shape — the error-mapping tests depend on instanceof.
  ApiError: class ApiError extends Error {
    readonly status: number;
    constructor(status: number, message: string) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  },
}));

const tokenMock = vi.fn<() => string | null>(() => "jwt-token-123");
vi.mock("./token-storage", () => ({
  getStoredToken: () => tokenMock(),
}));

import { ApiError, apiRequest } from "./api";
import {
  ACTIVE_STORE_KEY,
  getActiveStoreId,
  toStoreSelectionError,
} from "./active-store";
import { createListingDraft } from "./listings-api";

const apiRequestMock = vi.mocked(apiRequest);

/** Minimal localStorage stand-in — vitest runs under environment: "node". */
function stubStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  };
  vi.stubGlobal("window", { localStorage: storage });
  return map;
}

describe("getActiveStoreId", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns null without a window (SSR)", () => {
    vi.stubGlobal("window", undefined);
    expect(getActiveStoreId()).toBeNull();
  });

  it("returns null when nothing is stored", () => {
    stubStorage();
    expect(getActiveStoreId()).toBeNull();
  });

  it("reads the dashboard-persisted selection", () => {
    stubStorage({ [ACTIVE_STORE_KEY]: "store-b" });
    expect(getActiveStoreId()).toBe("store-b");
  });
});

describe("createListingDraft — store targeting", () => {
  const base = {
    title: "Draft",
    type: "PRODUCT" as const,
    categoryId: "cat-1",
  };

  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.unstubAllGlobals());

  it("sends the dashboard's selected store id in the request body", async () => {
    stubStorage({ [ACTIVE_STORE_KEY]: "store-b" });
    apiRequestMock.mockResolvedValue({ listing: { id: "l1" } } as never);

    await createListingDraft({
      ...base,
      mediaMode: "VIDEO",
      storeId: getActiveStoreId() ?? undefined,
    });

    const call = apiRequestMock.mock.calls[0];
    expect(call[0]).toBe("/listings");
    expect((call[1]?.body as Record<string, unknown>).storeId).toBe("store-b");
    expect((call[1]?.body as Record<string, unknown>).mediaMode).toBe("VIDEO");
  });

  it("a store switch changes the target of the next draft", async () => {
    const map = stubStorage({ [ACTIVE_STORE_KEY]: "store-a" });
    apiRequestMock.mockResolvedValue({ listing: { id: "l1" } } as never);

    await createListingDraft({
      ...base,
      storeId: getActiveStoreId() ?? undefined,
    });
    // Dashboard switcher writes the key; the next draft must target B.
    map.set(ACTIVE_STORE_KEY, "store-b");
    await createListingDraft({
      ...base,
      storeId: getActiveStoreId() ?? undefined,
    });

    const bodies = apiRequestMock.mock.calls.map(
      (c) => (c[1]?.body as Record<string, unknown>).storeId,
    );
    expect(bodies).toEqual(["store-a", "store-b"]);
  });

  it("omits storeId when no selection is stored (backend picks default)", async () => {
    stubStorage();
    apiRequestMock.mockResolvedValue({ listing: { id: "l1" } } as never);

    await createListingDraft({
      ...base,
      storeId: getActiveStoreId() ?? undefined,
    });

    const body = apiRequestMock.mock.calls[0][1]?.body as Record<
      string,
      unknown
    >;
    expect("storeId" in body ? body.storeId : undefined).toBeUndefined();
  });

  it("forwards an explicit storeId regardless of localStorage", async () => {
    stubStorage();
    apiRequestMock.mockResolvedValue({ listing: { id: "l1" } } as never);

    await createListingDraft({ ...base, mediaMode: "IMAGE", storeId: "s-42" });

    const body = apiRequestMock.mock.calls[0][1]?.body as Record<
      string,
      unknown
    >;
    expect(body.storeId).toBe("s-42");
    expect(body.mediaMode).toBe("IMAGE");
  });
});

describe("toStoreSelectionError — stale selection handling", () => {
  it("maps a 404 (stale/foreign store) to an actionable prompt", () => {
    const err = toStoreSelectionError(new ApiError(404, "Store not found"));
    expect(err).not.toBeNull();
    expect(err?.message).toMatch(/dashboard/i);
    expect(err?.message).toMatch(/different store/i);
  });

  it("does not map other statuses — backend messages stay authoritative", () => {
    expect(
      toStoreSelectionError(
        new ApiError(400, "This store is not active — reactivate it"),
      ),
    ).toBeNull();
    expect(toStoreSelectionError(new ApiError(401, "Unauthorised"))).toBeNull();
  });

  it("passes through non-API errors", () => {
    expect(toStoreSelectionError(new Error("network down"))).toBeNull();
    expect(toStoreSelectionError("weird")).toBeNull();
    expect(toStoreSelectionError(null)).toBeNull();
  });
});
