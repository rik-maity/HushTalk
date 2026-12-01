
import { useState } from "react";
import { Link } from "react-router-dom";

import AuthLayout from "../components/auth/AuthLayout";
import FormField from "../components/auth/FormField";
import AuthSubmitButton from "../components/auth/AuthSubmitButton";
import Alert from "../components/ui/Alert";

import { forgotPassword } from "../api/authApi";
import { getErrorMessage } from "../api/client";

export default function ForgotPasswordPage() {

  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleSubmit(event) {

    event.preventDefault();

    setBusy(true);
    setError("");
    setSuccess("");

    try {

      const message = await forgotPassword(email.trim());

      setSuccess(
        typeof message === "string"
          ? message
          : "If an account exists with this email, password reset instructions will be sent."
      );

    } catch (err) {

      setError(getErrorMessage(err));

    } finally {

      setBusy(false);

    }
  }

  return (
    <AuthLayout
      eyebrow="Account recovery"
      title="Forgot your password?"
      subtitle="Enter the email address associated with your HushTalk account."
      footer={
        <p className="text-center text-sm text-muted">
          Remembered it?{" "}
          <Link
            className="font-semibold text-brand"
            to="/login"
          >
            Back to sign in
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
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
        />

        {error && <Alert>{error}</Alert>}

        {success && (
          <Alert variant="info">
            {success}
          </Alert>
        )}

        <AuthSubmitButton busy={busy}>
          Send password reset link
        </AuthSubmitButton>

      </form>

    </AuthLayout>
  );
}
