
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import AuthLayout from "../components/auth/AuthLayout";
import FormField from "../components/auth/FormField";
import AuthSubmitButton from "../components/auth/AuthSubmitButton";
import GoogleSignInButton from "../components/auth/GoogleSignInButton";
import Alert from "../components/ui/Alert";

import {
  changePassword,
  linkGoogleAccount
} from "../api/authApi";

import { getErrorMessage } from "../api/client";
import { useAuth } from "../context/useAuth";

export default function AccountSecurityPage() {

  const navigate = useNavigate();
  const { logout } = useAuth();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [linkPassword, setLinkPassword] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleChangePassword(event) {

    event.preventDefault();

    setError("");
    setSuccess("");

    if (newPassword !== confirmPassword) {
      setError("The new passwords do not match.");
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

      await changePassword(
        currentPassword,
        newPassword
      );

      // The backend revokes refresh tokens after password change.
      await logout();

      navigate("/login", {
        replace: true,
        state: {
          message: "Password changed successfully. Please sign in again."
        }
      });

    } catch (err) {

      setError(getErrorMessage(err));

    } finally {

      setBusy(false);

    }
  }

  async function handleGoogleCredential(idToken) {

    setError("");
    setSuccess("");

    if (!linkPassword) {
      setError("Enter your current HushTalk password first.");
      return;
    }

    setBusy(true);

    try {

      await linkGoogleAccount(
        idToken,
        linkPassword
      );

      setLinkPassword("");

      setSuccess(
        "Google account linked successfully."
      );

    } catch (err) {

      setError(getErrorMessage(err));

    } finally {

      setBusy(false);

    }
  }

  return (
    <AuthLayout
      eyebrow="Account settings"
      title="Account security"
      subtitle="Manage your password and connected Google sign-in method."
      footer={
        <p className="text-center text-sm text-muted">
          <Link
            className="font-semibold text-brand"
            to="/"
          >
            Back to HushTalk
          </Link>
        </p>
      }
    >

      <div className="space-y-8">

        {/* CHANGE PASSWORD */}

        <section>

          <h3 className="font-semibold text-ink">
            Change password
          </h3>

          <p className="mt-1 text-sm text-muted">
            Available for accounts with an email/password login.
            Google-only accounts continue to use Google sign-in.
          </p>

          <form
            onSubmit={handleChangePassword}
            className="mt-4 space-y-3"
          >

            <FormField
              label="Current password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) =>
                setCurrentPassword(event.target.value)
              }
              placeholder="Current password"
            />

            <FormField
              label="New password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              value={newPassword}
              onChange={(event) =>
                setNewPassword(event.target.value)
              }
              placeholder="At least 8 characters"
            />

            <FormField
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              value={confirmPassword}
              onChange={(event) =>
                setConfirmPassword(event.target.value)
              }
              placeholder="Enter the password again"
            />

            <AuthSubmitButton busy={busy}>
              Change password
            </AuthSubmitButton>

          </form>

        </section>

        <div className="h-px bg-slate-100" />

        {/* LINK GOOGLE */}

        <section>

          <h3 className="font-semibold text-ink">
            Link Google account
          </h3>

          <p className="mt-1 text-sm text-muted">
            Confirm your HushTalk password, then select the
            Google account you want to link.
          </p>

          <div className="mt-4 space-y-3">

            <FormField
              label="Current HushTalk password"
              type="password"
              autoComplete="current-password"
              value={linkPassword}
              onChange={(event) =>
                setLinkPassword(event.target.value)
              }
              placeholder="Confirm your HushTalk password"
            />

            <GoogleSignInButton
              onCredential={handleGoogleCredential}
              disabled={busy}
            />

          </div>

        </section>

        {error && <Alert>{error}</Alert>}

        {success && (
          <Alert variant="info">
            {success}
          </Alert>
        )}

      </div>

    </AuthLayout>
  );
}
