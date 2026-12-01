import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import AuthLayout from "../components/auth/AuthLayout";
import FormField from "../components/auth/FormField";
import AuthSubmitButton from "../components/auth/AuthSubmitButton";
import GoogleSignInButton from "../components/auth/GoogleSignInButton";
import Alert from "../components/ui/Alert";

import { useAuth } from "../context/useAuth";
import { getErrorMessage } from "../api/client";
import { resendVerification } from "../api/authApi";

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const {
    login,
    loginWithGoogle
  } = useAuth();

  const [form, setForm] = useState({
    email: "",
    password: ""
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(
    location.state?.message || ""
  );

  const [googleUsername, setGoogleUsername] = useState("");
  const [googleToken, setGoogleToken] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();

    setBusy(true);
    setError("");
    setSuccess("");

    try {
      await login(form);
      navigate("/", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleResendVerification() {
    setBusy(true);
    setError("");
    setSuccess("");

    try {
      await resendVerification(form.email);

      setSuccess(
        "If your account is unverified, a new verification email has been sent."
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleCredential(token) {
    setGoogleToken(token);
    setBusy(true);
    setError("");
    setSuccess("");

    try {
      await loginWithGoogle(token, googleUsername);
      navigate("/", { replace: true });
    } catch (err) {
      const message = getErrorMessage(err);

      if (message.includes("USERNAME_REQUIRED")) {
        setSuccess(
          "Choose a HushTalk username to finish creating your account."
        );
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function continueGoogleRegistration() {
    if (!googleToken) return;

    setBusy(true);
    setError("");

    try {
      await loginWithGoogle(
        googleToken,
        googleUsername
      );

      navigate("/", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      eyebrow="Welcome back"
      title="Sign in to HushTalk"
      subtitle="Enter your account details to continue."
      footer={
        <p className="text-center text-sm text-muted">
          New to HushTalk?{" "}
          <Link
            className="font-semibold text-brand"
            to="/register"
          >
            Create an account
          </Link>
        </p>
      }
    >
      <form
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <FormField
          label="Email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={(e) =>
            setForm({
              ...form,
              email: e.target.value
            })
          }
          placeholder="you@example.com"
        />

        <FormField
          label="Password"
          type="password"
          autoComplete="current-password"
          value={form.password}
          onChange={(e) =>
            setForm({
              ...form,
              password: e.target.value
            })
          }
          placeholder="Your password"
        />

<div className="flex justify-end">
  <Link
    to="/forgot-password"
    className="text-sm font-semibold text-brand"
  >
    Forgot password?
  </Link>
</div>


        {error && <Alert>{error}</Alert>}

        {success && (
          <p className="text-sm text-green-700">
            {success}
          </p>
        )}

        <AuthSubmitButton busy={busy}>
          Sign in
        </AuthSubmitButton>
      </form>

      {error.toLowerCase().includes("verify your email") && (
        <button
          type="button"
          disabled={busy || !form.email}
          onClick={handleResendVerification}
          className="mt-3 w-full text-sm font-semibold text-brand"
        >
          Resend verification email
        </button>
      )}

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-slate-200" />
        <span className="text-xs text-muted">OR</span>
        <div className="h-px flex-1 bg-slate-200" />
      </div>

      <GoogleSignInButton
        onCredential={handleGoogleCredential}
        disabled={busy}
      />

      {success.includes("Choose a HushTalk username") && (
        <div className="mt-4 space-y-3">
          <FormField
            label="Choose your HushTalk username"
            value={googleUsername}
            onChange={(e) =>
              setGoogleUsername(e.target.value)
            }
            minLength={3}
            maxLength={30}
            placeholder="your_username"
          />

          <button
            type="button"
            disabled={busy || !googleUsername.trim()}
            onClick={continueGoogleRegistration}
            className="w-full rounded-xl bg-brand px-4 py-3 font-semibold text-white disabled:opacity-50"
          >
            Continue with Google
          </button>
        </div>
      )}
    </AuthLayout>
  );
}