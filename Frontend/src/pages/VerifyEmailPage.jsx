
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import AuthLayout from "../components/auth/AuthLayout";
import { verifyEmail } from "../api/authApi";
import { getErrorMessage } from "../api/client";

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();

  const token = searchParams.get("token");

  const [loading, setLoading] = useState(true);
  const [success, setSuccess] = useState(false);
  const [message, setMessage] = useState("");

  // Prevent duplicate verification requests in React StrictMode.
  const verificationRequest = useRef({
    token: null,
    promise: null,
  });

  useEffect(() => {
    let active = true;

    async function verify() {
      if (!token) {
        setMessage("Verification token is missing.");
        setLoading(false);
        return;
      }

      try {
        // Reuse the existing request if the effect runs again
        // with the same token.
        if (verificationRequest.current.token !== token) {
          verificationRequest.current = {
            token,
            promise: verifyEmail(token),
          };
        }

        const response = await verificationRequest.current.promise;

        if (active) {
          setSuccess(true);
          setMessage(response);
        }
      } catch (error) {
        if (active) {
          setSuccess(false);
          setMessage(getErrorMessage(error));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    verify();

    return () => {
      active = false;
    };
  }, [token]);

  return (
    <AuthLayout
      eyebrow="Email verification"
      title="Verify your email"
      subtitle="Confirm your email address to activate your HushTalk account."
    >
      {loading ? (
        <p className="text-sm text-muted">
          Verifying your email...
        </p>
      ) : (
        <div className="space-y-4">
          <p
            className={`text-sm ${
              success ? "text-green-700" : "text-red-600"
            }`}
          >
            {message}
          </p>

          {success && (
            <Link
              to="/login"
              className="block rounded-xl bg-brand px-4 py-3 text-center font-semibold text-white"
            >
              Continue to login
            </Link>
          )}

          {!success && (
            <Link
              to="/login"
              className="block text-center text-sm font-semibold text-brand"
            >
              Back to login
            </Link>
          )}
        </div>
      )}
    </AuthLayout>
  );
}
