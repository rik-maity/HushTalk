
import { useEffect, useRef, useState } from "react";

const GOOGLE_SCRIPT = "https://accounts.google.com/gsi/client";

// Module-level singleton: shared across component mounts.
let googleScriptPromise = null;
let initializedClientId = null;
let credentialHandler = null;
let credentialHandlerOwner = null;

function loadGoogleScript() {
  if (window.google?.accounts?.id) {
    return Promise.resolve();
  }

  if (googleScriptPromise) {
    return googleScriptPromise;
  }

  googleScriptPromise = new Promise((resolve, reject) => {
    let script = document.querySelector(
      `script[src="${GOOGLE_SCRIPT}"]`
    );

    if (!script) {
      script = document.createElement("script");
      script.src = GOOGLE_SCRIPT;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    script.addEventListener(
      "load",
      () => resolve(),
      { once: true }
    );

    script.addEventListener(
      "error",
      () => reject(new Error("Failed to load Google Sign-In")),
      { once: true }
    );
  }).catch((error) => {
    googleScriptPromise = null;
    throw error;
  });

  return googleScriptPromise;
}

function initializeGoogleOnce(clientId) {
  if (initializedClientId === clientId) {
    return;
  }

  if (initializedClientId && initializedClientId !== clientId) {
    throw new Error(
      "Google Sign-In was already initialized with a different Client ID."
    );
  }

  if (!window.google?.accounts?.id) {
    throw new Error("Google Identity Services is not loaded.");
  }

  window.google.accounts.id.initialize({
    client_id: clientId,
    callback: (response) => {
      credentialHandler?.(response.credential);
    }
  });

  initializedClientId = clientId;
}

export default function GoogleSignInButton({
  onCredential,
  disabled = false
}) {
  const buttonRef = useRef(null);
  const callbackRef = useRef(onCredential);

  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  // Always use the latest callback without reinitializing Google.
  useEffect(() => {
    callbackRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    let active = true;
    const owner = Symbol("google-sign-in-instance");

    async function setupGoogleSignIn() {
      try {
        const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

        if (!clientId) {
          setError("Google Sign-In is not configured.");
          return;
        }

        await loadGoogleScript();

        // Prevent Strict Mode's first effect from initializing.
        if (!active) return;

        credentialHandlerOwner = owner;

        credentialHandler = (credential) => {
          if (active) {
            callbackRef.current?.(credential);
          }
        };

        initializeGoogleOnce(clientId);

        if (!active || !buttonRef.current) return;

        buttonRef.current.innerHTML = "";

        window.google.accounts.id.renderButton(
          buttonRef.current,
          {
            theme: "outline",
            size: "large",
            shape: "rectangular",
            text: "continue_with",
            width: 320
          }
        );

        setReady(true);
      } catch (err) {
        if (active) {
          console.error("Google Sign-In initialization failed:", err);
          setError(err.message || "Unable to initialize Google Sign-In.");
        }
      }
    }

    setupGoogleSignIn();

    return () => {
      active = false;

      if (credentialHandlerOwner === owner) {
        credentialHandler = null;
        credentialHandlerOwner = null;
      }
    };
  }, []);

  if (!import.meta.env.VITE_GOOGLE_CLIENT_ID) {
    return (
      <p className="text-xs text-red-500 text-center">
        Google Sign-In is not configured.
      </p>
    );
  }

  return (
    <div className={disabled ? "pointer-events-none opacity-50" : ""}>
      <div
        ref={buttonRef}
        className="flex justify-center min-h-10"
      />

      {!ready && !error && (
        <p className="mt-1 text-xs text-muted text-center">
          Loading Google Sign-In…
        </p>
      )}

      {error && (
        <p className="mt-1 text-xs text-red-500 text-center">
          {error}
        </p>
      )}
    </div>
  );
}
