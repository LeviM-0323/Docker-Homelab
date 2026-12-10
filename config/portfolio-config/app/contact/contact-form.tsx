"use client";

import { useState, type FormEvent } from "react";

export function ContactForm() {
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setPending(true);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          email: form.get("email"),
          message: form.get("message"),
        }),
      });
      const body = await response.json() as { error?: string; message?: string };
      if (!response.ok) {
        setError(body.error ?? "Your message could not be sent.");
        return;
      }
      setMessage(body.message ?? "Your message has been sent.");
      formElement.reset();
    } catch {
      setError("Your message could not be sent right now. Please try again later.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="login-form contact-form" onSubmit={submit}>
      <label htmlFor="contact-name">Your name</label>
      <input id="contact-name" name="name" autoComplete="name" maxLength={100} required />
      <label htmlFor="contact-email">Your email</label>
      <input
        id="contact-email"
        name="email"
        type="email"
        autoComplete="email"
        maxLength={254}
        required
      />
      <label htmlFor="contact-message">Message</label>
      <textarea id="contact-message" name="message" minLength={10} maxLength={5000} required />
      {error ? <p className="login-error" role="alert">{error}</p> : null}
      {message ? <p className="login-success" role="status">{message}</p> : null}
      <button className="button-link" disabled={pending} type="submit">
        {pending ? "Sending..." : "Send message"}
      </button>
    </form>
  );
}
