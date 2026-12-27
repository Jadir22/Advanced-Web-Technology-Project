import "server-only";
import { cookies } from "next/headers";
import {
  ACCESS_COOKIE,
  getApiBaseUrl,
  upstreamMessage,
} from "./auth-server";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

type ApiOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  auth?: boolean;
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
};

export async function apiRequest(
  path: string,
  options: ApiOptions = {},
): Promise<Response> {
  const { method = "GET", auth = true, query, body } = options;
  const base = new URL(getApiBaseUrl());

  if (!/^https?:$/.test(base.protocol) || !/^\/(?!\/)/.test(path)) {
    throw new Error("Invalid API URL or path");
  }

  const url = new URL(path, base);

  if (url.origin !== base.origin || url.username || url.password) {
    throw new Error("Invalid API origin");
  }

  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  }

  const headers = new Headers();

  if (auth) {
    const token = (await cookies()).get(ACCESS_COOKIE)?.value;

    if (!token) {
      throw new ApiError(401, "Login required");
    }

    headers.set("Authorization", `Bearer ${token}`);
  }

  let payload: BodyInit | undefined;

  if (body !== undefined) {
    if (method === "GET") {
      throw new Error("GET cannot have a body");
    }

    if (body instanceof FormData) {
      payload = body;
    } else {
      headers.set("Content-Type", "application/json");
      payload = JSON.stringify(body);
    }
  }

  let response: Response;

  try {
    response = await fetch(url, {
      method,
      headers,
      body: payload,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.name === "TimeoutError"
    ) {
      throw new ApiError(504, "API request timed out");
    }

    throw new ApiError(502, "Could not reach the API");
  }

  if (!response.ok) {
    const fallback = "Request failed";

    const data =
      response.status < 500
        ? await response.json().catch(() => null)
        : null;

    throw new ApiError(
      response.status,
      upstreamMessage(data, fallback).trim() || fallback,
    );
  }

  return response;
}

export async function apiJson<T = unknown>(
  path: string,
  options: ApiOptions = {},
): Promise<T | null> {
  const response = await apiRequest(path, options);

  if (response.status === 204 || response.status === 205) {
    return null;
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError(502, "Invalid JSON response");
  }
}