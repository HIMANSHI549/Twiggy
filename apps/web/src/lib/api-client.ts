import "server-only";
import { serverEnv } from "./env";
import type { ApiError } from "./types";

export class ApiRequestError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "object" &&
    value.error !== null &&
    "code" in value.error &&
    typeof value.error.code === "string" &&
    "message" in value.error &&
    typeof value.error.message === "string"
  );
}

export interface ApiClient {
  commerce: {
    request<T>(
      path: string,
      init?: RequestInit,
      authorization?: string,
    ): Promise<T>;
  };
  genie: {
    request<T>(
      path: string,
      init?: RequestInit,
      authorization?: string,
    ): Promise<T>;
    stream(
      path: string,
      init?: RequestInit,
      authorization?: string,
    ): Promise<Response>;
  };
}

export function createApiClient(): ApiClient {
  function createRequest(baseUrl: string) {
    return async function request<T>(
      path: string,
      init?: RequestInit,
      authorization?: string,
    ): Promise<T> {
      const response = await fetch(
        new URL(path.replace(/^\/+/, ""), `${baseUrl.replace(/\/+$/, "")}/`),
        {
          ...init,
          headers: {
            Accept: "application/json",
            ...(authorization ? { Authorization: authorization } : {}),
            ...init?.headers,
          },
        },
      );
      const payload: unknown = await response.json();
      if (!response.ok) {
        const error = isApiError(payload)
          ? payload.error
          : { code: "API_REQUEST_FAILED", message: "The request failed." };
        throw new ApiRequestError(error.code, error.message);
      }
      return payload as T;
    };
  }

  return {
    commerce: { request: createRequest(serverEnv.COMMERCE_API_URL) },
    genie: {
      request: createRequest(serverEnv.GENIE_API_URL),
      stream: async (
        path: string,
        init?: RequestInit,
        authorization?: string,
      ): Promise<Response> => {
        const response = await fetch(
          new URL(
            path.replace(/^\/+/, ""),
            `${serverEnv.GENIE_API_URL.replace(/\/+$/, "")}/`,
          ),
          {
            ...init,
            headers: {
              Accept: "text/event-stream",
              ...(authorization ? { Authorization: authorization } : {}),
              ...init?.headers,
            },
          },
        );
        if (!response.ok) {
          const payload: unknown = await response.json();
          const error = isApiError(payload)
            ? payload.error
            : { code: "GENIE_REQUEST_FAILED", message: "The request failed." };
          throw new ApiRequestError(error.code, error.message);
        }
        return response;
      },
    },
  };
}
