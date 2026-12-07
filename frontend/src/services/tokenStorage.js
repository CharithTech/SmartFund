export const ACCESS_TOKEN_KEY = "smartfund_access_token";

function useSessionStorage(operation) {
  try {
    return operation(window.sessionStorage);
  } catch {
    throw new Error(
      "Browser session storage is unavailable. Enable it and try again.",
    );
  }
}

export function getAccessToken() {
  return useSessionStorage((storage) => storage.getItem(ACCESS_TOKEN_KEY));
}

export function setAccessToken(token) {
  if (typeof token !== "string" || token.length === 0) {
    throw new Error("The access token is invalid.");
  }
  useSessionStorage((storage) => storage.setItem(ACCESS_TOKEN_KEY, token));
}

export function clearAccessToken() {
  useSessionStorage((storage) => storage.removeItem(ACCESS_TOKEN_KEY));
}
