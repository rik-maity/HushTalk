import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import AuthLayout from "../components/auth/AuthLayout";
import FormField from "../components/auth/FormField";
import AuthSubmitButton from "../components/auth/AuthSubmitButton";
import GoogleSignInButton from "../components/auth/GoogleSignInButton";
import Alert from "../components/ui/Alert";

import { useAuth } from "../context/AuthContext";
import { getErrorMessage } from "../api/client";

export default function RegisterPage() {
  const navigate = useNavigate();

  const {
    register,
    loginWithGoogle
  } = useAuth();

  const [form, setForm] = useState({
    username: "",
    email: "",
    password: ""
  });

  const [googleUsername, setGoogleUsername] = useState("");
  const [googleToken, setGoogleToken] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();

    setBusy(true);
    setError("");
    setSuccess("");

    try {
      await register(form);

      navigate("/login", {
        replace: true,
        state: {
          message: "Registration successful. Check your email to verify your account."
        }
      });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleCredential(token) {
    setGoogleToken(token);
    setError("");
    setSuccess("");

    setBusy(true);

    try {
      await loginWithGoogle(token, googleUsername);
      navigate("/", { replace: true });
    } catch (err) {
      const message = getErrorMessage(err);

      if (message.includes("USERNAME_REQUIRED")) {
        setSuccess("Choose a HushTalk username to finish creating your account.");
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
      eyebrow="Get started"
      title="Create your account"
      subtitle="Create your HushTalk account and verify your email."
      footer={
        <p className="text-center text-sm text-muted">
          Already have an account?{" "}
          <Link
            className="font-semibold text-brand"
            to="/login"
          >
            Sign in
          </Link>
        </p>
      }
    >
      <form
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <FormField
          label="Username"
          autoComplete="username"
          minLength={3}
          maxLength={30}
          value={form.username}
          onChange={(e) =>
            setForm({
              ...form,
              username: e.target.value
            })
          }
          placeholder="Choose a username"
        />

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
          autoComplete="new-password"
          minLength={8}
          maxLength={72}
          value={form.password}
          onChange={(e) =>
            setForm({
              ...form,
              password: e.target.value
            })
          }
          placeholder="At least 8 characters"
        />

        {error && <Alert>{error}</Alert>}

        <AuthSubmitButton busy={busy}>
          Create account
        </AuthSubmitButton>
      </form>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-slate-200" />
        <span className="text-xs text-muted">OR</span>
        <div className="h-px flex-1 bg-slate-200" />
      </div>

      <GoogleSignInButton
        onCredential={handleGoogleCredential}
        disabled={busy}
      />

      {success && (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-green-700">
            {success}
          </p>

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

          <AuthSubmitButton
  type="button"
  busy={busy}
  disabled={!googleUsername.trim()}
  onClick={continueGoogleRegistration}
>
  Continue with Google
</AuthSubmitButton>
        </div>
      )}
    </AuthLayout>
  );
}