/**
 * Central API client for the LOOP NEARA NestJS backend.
 *
 * All fetch logic for backend endpoints lives under src/lib — components
 * should call service functions (e.g. src/lib/auth-api.ts) instead of
 * fetching directly.
 *
 * The base URL comes from NEXT_PUBLIC_API_URL so the same build can point at
 * different environments. It must include the backend's global prefix ("/api").
 */

const DEFAULT_API_URL = "http://localhost:4000/api";

export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? DEFAULT_API_URL
).replace(/\/+$/, "");

/** Shape of a NestJS error response body. */
interface NestErrorBody {
  statusCode?: number;
  /** NestJS sends a string for thrown exceptions, or string[] for ValidationPipe errors. */
  message?: string | string[];
  error?: string;
}

export class ApiError extends Error {
  /** HTTP status code, or 0 for network-level failures (backend unreachable). */
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function normalizeMessage(body: NestErrorBody | null, fallback: string) {
  if (body?.message) {
    return Array.isArray(body.message)
      ? body.message.join(". ")
      : body.message;
  }
  return fallback;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** Bearer token to attach, if the endpoint requires authentication. */
  token?: string | null;
}

export async function apiRequest<T>(
  path: string,
  { method = "GET", body, token }: RequestOptions = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      0,
      "Unable to reach the server. Check your connection and try again.",
    );
  }

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => null)) as
      | NestErrorBody
      | null;
    throw new ApiError(
      response.status,
      normalizeMessage(errorBody, `Request failed (${response.status})`),
    );
  }

  return (await response.json()) as T;
}
