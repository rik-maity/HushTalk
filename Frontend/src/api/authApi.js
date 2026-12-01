
import { api } from "./client";

export async function registerUser(payload) {
  const { data } = await api.post("/api/v1/users", payload);
  return data;
}

export async function loginUser(payload) {
  const { data } = await api.post("/api/v1/auth/login", payload);
  return data;
}

export async function googleLogin(payload) {
  const { data } = await api.post("/api/v1/auth/google", payload);
  return data;
}

export async function linkGoogleAccount(idToken, currentPassword) {
  await api.post("/api/v1/auth/google/link", {
    idToken,
    currentPassword
  });
}

export async function verifyEmail(token) {
  const { data } = await api.post("/api/v1/auth/verify-email", {
    token
  });
  return data;
}

export async function resendVerification(email) {
  const { data } = await api.post(
    "/api/v1/auth/resend-verification",
    { email }
  );
  return data;
}

export async function forgotPassword(email) {
  const { data } = await api.post(
    "/api/v1/auth/forgot-password",
    { email }
  );
  return data;
}

export async function resetPassword(token, newPassword) {
  const { data } = await api.post(
    "/api/v1/auth/reset-password",
    { token, newPassword }
  );
  return data;
}

export async function changePassword(currentPassword, newPassword) {
  const { data } = await api.put(
    "/api/v1/auth/change-password",
    {
      currentPassword,
      newPassword
    }
  );
  return data;
}

export async function logoutUser(refreshToken) {
  if (!refreshToken) return;

  await api.post("/api/v1/auth/logout", {
    refreshToken
  });
}
