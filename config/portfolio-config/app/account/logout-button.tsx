"use client";

import { useState } from "react";

export function LogoutButton() {
  const [error, setError] = useState(false);

  return (
    <>
      <button
        className="quiet-link account-logout"
        type="button"
        onClick={async () => {
          setError(false);
          try {
            const response = await fetch("/api/auth/logout", { method: "POST" });
            if (!response.ok) {
              throw new Error("Logout failed");
            }
            window.location.assign("/login");
          } catch {
            setError(true);
          }
        }}
      >
        Sign out
      </button>
      {error ? <span className="login-error" role="alert">Could not sign out. Try again.</span> : null}
    </>
  );
}
