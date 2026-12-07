import { getAccessToken } from "./tokenStorage";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(message, status = 0, detail = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function apiRequest(
  path,
  { method = "GET", body, authenticated = true } = {},
) {
  if (!API_BASE_URL) {
    throw new ApiError(
      "VITE_API_BASE_URL is not configured. Set it before signing in.",
    );
  }

  const headers = { Accept: "application/json" };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (authenticated) {
    const token = getAccessToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const endpoint = path.startsWith("/") ? path : `/${path}`;
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new ApiError(
        "Unable to reach SmartFund. Check your network connection and try again.",
      );
    }
    throw error;
  }

  if (response.status === 204) {
    return null;
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    if (!response.ok) {
      throw new ApiError(
        `Request failed with status ${response.status}.`,
        response.status,
      );
    }
    throw new ApiError(
      "The server returned an invalid response.",
      response.status,
    );
  }

  if (!response.ok) {
    const responseDetail = isObject(payload) ? payload.detail : null;
    const detail =
      typeof responseDetail === "string"
        ? responseDetail.trim()
        : "";
    throw new ApiError(
      detail || `Request failed with status ${response.status}.`,
      response.status,
      responseDetail,
    );
  }

  return payload;
}
