import { ApiError, apiRequest } from "./apiClient";
import {
  clearAccessToken,
  getAccessToken,
  setAccessToken,
} from "./tokenStorage";

const ROLE_HOME_PATHS = {
  admin: "/admin",
  startup: "/startup",
  investor: "/investor",
};

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseUserResponse(value) {
  if (
    !isObject(value) ||
    !Number.isInteger(value.id) ||
    typeof value.full_name !== "string" ||
    typeof value.email !== "string" ||
    typeof value.role !== "string" ||
    typeof value.is_active !== "boolean"
  ) {
    throw new ApiError("The server returned an invalid user profile.", 200);
  }

  if (!Object.hasOwn(ROLE_HOME_PATHS, value.role)) {
    throw new ApiError(
      "This account has an unsupported role. Contact an administrator.",
      403,
    );
  }

  if (!value.is_active) {
    throw new ApiError(
      "This account is inactive. Contact an administrator.",
      403,
    );
  }

  return value;
}

export function getRoleHomePath(role) {
  return Object.hasOwn(ROLE_HOME_PATHS, role) ? ROLE_HOME_PATHS[role] : null;
}

export function getStoredAccessToken() {
  return getAccessToken();
}

export async function getCurrentUser() {
  const response = await apiRequest("/api/auth/me");
  return parseUserResponse(response);
}

export async function registerAccount({ full_name, email, password, role }) {
  const response = await apiRequest("/api/auth/register", {
    method: "POST",
    body: { full_name, email, password, role },
    authenticated: false,
  });

  if (
    !isObject(response) ||
    !Number.isInteger(response.id) ||
    typeof response.full_name !== "string" ||
    typeof response.email !== "string" ||
    response.role !== role ||
    typeof response.is_active !== "boolean" ||
    !response.is_active
  ) {
    throw new ApiError(
      "The registration endpoint returned an invalid account response.",
      201,
    );
  }

  return response;
}

export async function signIn(email, password) {
  const response = await apiRequest("/api/auth/login", {
    method: "POST",
    body: { email, password },
    authenticated: false,
  });

  if (
    !isObject(response) ||
    typeof response.access_token !== "string" ||
    response.access_token.length === 0 ||
    response.token_type !== "bearer"
  ) {
    throw new ApiError("The login endpoint returned an invalid token response.");
  }

  setAccessToken(response.access_token);

  try {
    return await getCurrentUser();
  } catch (error) {
    clearAccessToken();
    if (error instanceof ApiError && error.status === 401) {
      throw new ApiError(
        "Your account could not be verified. Please sign in again.",
        401,
      );
    }
    throw error;
  }
}

export function clearStoredAccessToken() {
  clearAccessToken();
}
