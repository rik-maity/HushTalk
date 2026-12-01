
import { useState } from "react";
import {
  Link,
  useNavigate,
  useSearchParams
} from "react-router-dom";

import AuthLayout from "../components/auth/AuthLayout";
import FormField from "../components/auth/FormField";
import AuthSubmitButton from "../components/auth/AuthSubmitButton";
import Alert from "../components/ui/Alert";

import { resetPassword } from "../api/authApi";
import { getErrorMessage } from "../api/client";

export default function ResetPasswordPage() {

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const token = searchParams.get("token");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {

    event.preventDefault();
    setError("");

    if (!token) {
      setError("Password reset token is missing.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    if (
      newPassword.length < 8 ||
      newPassword.length > 72
    ) {
      setError("Password must be between 8 and 72 characters.");
      return;
    }

    setBusy(true);

    try {

      await resetPassword(token, newPassword);

      navigate("/login", {
        replace: true,
        state: {
          message: "Password reset successfully. Sign in with your new password."
        }
      });

    } catch (err) {

      setError(getErrorMessage(err));

    } finally {

      setBusy(false);

    }
  }

  return (
    <AuthLayout
      eyebrow="Account recovery"
      title="Set a new password"
      subtitle="Choose a new password for your HushTalk account."
      footer={
        <p className="text-center text-sm text-muted">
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
          label="New password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={72}
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          placeholder="At least 8 characters"
        />

        <FormField
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={72}
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          placeholder="Enter the password again"
        />

        {error && <Alert>{error}</Alert>}

        <AuthSubmitButton busy={busy}>
          Reset password
        </AuthSubmitButton>

      </form>

    </AuthLayout>
  );
}
