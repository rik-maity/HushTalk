
import axios from "axios";

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8080";

export const WS_URL =
  import.meta.env.VITE_WS_URL || "ws://localhost:8080/ws";

export const AUTH_STORAGE_KEY = "hushtalk_auth";

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json"
  }
});

let refreshPromise = null;

function readStoredAuth() {
  try {
    return JSON.parse(
      localStorage.getItem(AUTH_STORAGE_KEY) || "null"
    );
  } catch {
    return null;
  }
}

function notifyAuthUpdated(auth) {
  window.dispatchEvent(
    new CustomEvent("hushtalk:auth-updated", {
      detail: auth
    })
  );
}

function expireSession() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
  applyAccessToken(null);

  window.dispatchEvent(
    new Event("hushtalk:auth-expired")
  );
}

export function applyAccessToken(token) {
  if (token) {
    api.defaults.headers.common.Authorization =
      `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common.Authorization;
  }
}

export async function refreshAccessToken() {
  const auth = readStoredAuth();

  if (!auth?.refreshToken) {
    expireSession();

    throw new Error(
      "Your session has expired. Please log in again."
    );
  }

  if (!refreshPromise) {
    refreshPromise = axios.post(
      `${API_BASE_URL}/api/v1/auth/refresh`,
      {
        refreshToken: auth.refreshToken
      },
      {
        headers: {
          "Content-Type": "application/json"
        }
      }
    )
      .then(({ data }) => {
        if (!data.accessToken || !data.refreshToken) {
          throw new Error("Invalid token refresh response.");
        }

        localStorage.setItem(
          AUTH_STORAGE_KEY,
          JSON.stringify(data)
        );

        applyAccessToken(data.accessToken);
        notifyAuthUpdated(data);

        return data;
      })
      .catch((error) => {
        expireSession();
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

// Public authentication endpoints must not receive
// an old access token from localStorage.
const publicAuthPaths = [
  "/api/v1/auth/login",
  "/api/v1/auth/google",
  "/api/v1/auth/refresh",
  "/api/v1/auth/logout",
  "/api/v1/auth/verify-email",
  "/api/v1/auth/resend-verification",
  "/api/v1/auth/forgot-password",
  "/api/v1/auth/reset-password"
];

function isPublicAuthRequest(config) {
  const url = config.url || "";
  const method = (config.method || "get").toLowerCase();

  return (
    publicAuthPaths.some((path) => url.includes(path)) ||
    (
      url.includes("/api/v1/users") &&
      method === "post"
    )
  );
}

// Attach the access token only to requests that need authentication.
api.interceptors.request.use((config) => {

  if (isPublicAuthRequest(config)) {

    if (config.headers?.delete) {
      config.headers.delete("Authorization");
    } else if (config.headers) {
      delete config.headers.Authorization;
    }

    return config;
  }

  const auth = readStoredAuth();

  if (auth?.accessToken) {
    config.headers.Authorization =
      `Bearer ${auth.accessToken}`;
  }

  return config;
});

// These requests must never trigger automatic refresh.
// Google linking is intentionally excluded from refresh retries,
// but still receives the authenticated access token above.
function isAuthenticationRequest(config) {
  const url = config.url || "";

  return (
    isPublicAuthRequest(config) ||
    url.includes("/api/v1/auth/google/link")
  );
}

api.interceptors.response.use(
  (response) => response,

  async (error) => {
    const originalRequest = error.config;

    if (
      error.response?.status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      isAuthenticationRequest(originalRequest)
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      const refreshedAuth = await refreshAccessToken();

      originalRequest.headers.Authorization =
        `Bearer ${refreshedAuth.accessToken}`;

      return api(originalRequest);

    } catch (refreshError) {
      return Promise.reject(refreshError);
    }
  }
);


export function getErrorMessage(error) {

  const status = error?.response?.status;

  const serverMessage =
    error?.response?.data?.message ||
    error?.response?.data?.detail;

  if (status === 401) {
    return "Your session has expired. Please sign in again.";
  }

  if (status === 403) {
    return "You don't have permission to perform this action.";
  }

  if (status === 404) {
    return "This item is no longer available.";
  }

  if (status === 409) {
    return "The information has changed. Please try again.";
  }

  if (status >= 500) {
    return "Something went wrong on our server. Please try again.";
  }

  if (!error?.response) {
    return "Unable to reach HushTalk. Check your internet connection.";
  }

  if (
    typeof serverMessage === "string" &&
    serverMessage.trim() &&
    !/exception|stack trace|jdbc|sqlstate|org\.springframework/i.test(
      serverMessage
    )
  ) {
    return serverMessage;
  }

  return "Please check your information and try again.";
}


export function getUserIdFromToken(token) {
  try {
    const payload = token.split(".")[1];

    const base64 = payload
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const padded = base64.padEnd(
      Math.ceil(base64.length / 4) * 4,
      "="
    );

    const decoded = JSON.parse(atob(padded));

    return decoded.userId ?? null;

  } catch {
    return null;
  }
}
