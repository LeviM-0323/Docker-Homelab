"use client";

import { useState, type FormEvent } from "react";

export function RegisterForm() {
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setPending(true);
    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          username: form.get("username"),
          email: form.get("email"),
          password: form.get("password"),
        }),
      });
      const body = await response.json() as { error?: string; message?: string };
      if (!response.ok) {
        setError(body.error ?? "Registration failed.");
        return;
      }
      setMessage(body.message ?? "Check your email to verify your account.");
      event.currentTarget.reset();
    } catch {
      setError("Registration is temporarily unavailable.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="login-form" onSubmit={submit}>
      <label htmlFor="username">Username</label>
      <input id="username" name="username" autoComplete="username" required />
      <label htmlFor="email">Email</label>
      <input id="email" name="email" type="email" autoComplete="email" required />
      <label htmlFor="password">Password</label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        required
      />
      {error ? <p className="login-error" role="alert">{error}</p> : null}
      {message ? <p className="login-success" role="status">{message}</p> : null}
      <button className="button-link" disabled={pending} type="submit">
        {pending ? "Creating account..." : "Create account"}
      </button>
    </form>
  );
}
