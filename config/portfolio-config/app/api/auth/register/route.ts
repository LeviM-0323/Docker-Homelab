import { registerAccount } from "../../../../lib/auth";
import { sendVerificationEmail } from "../../../../lib/mail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Enter a username, email, and password." },
      { status: 400 },
    );
  }

  if (
    !body ||
    typeof body !== "object" ||
    !("username" in body) ||
    !("email" in body) ||
    !("password" in body) ||
    typeof body.username !== "string" ||
    typeof body.email !== "string" ||
    typeof body.password !== "string"
  ) {
    return Response.json(
      { error: "Enter a username, email, and password." },
      { status: 400 },
    );
  }

  const username = body.username.trim();
  const email = body.email.trim().toLowerCase();
  const password = body.password;
  if (!/^[A-Za-z0-9_-]{3,32}$/.test(username)) {
    return Response.json(
      { error: "Use 3-32 letters, numbers, underscores, or hyphens for your username." },
      { status: 400 },
    );
  }
  if (username.toLowerCase() === "admin") {
    return Response.json(
      { error: "That username is reserved." },
      { status: 409 },
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (password.length < 8) {
    return Response.json(
      { error: "Use at least 8 characters for your password." },
      { status: 400 },
    );
  }

  try {
    const result = await registerAccount(username, email, password);
    if (result.status === "duplicate") {
      return Response.json(
        { error: "That username or email is already registered." },
        { status: 409, headers: { "Cache-Control": "no-store" } },
      );
    }

    await sendVerificationEmail(email, username, result.verificationToken);
    return Response.json(
      { ok: true, message: "Check your email to verify your account." },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    console.error("Registration or verification email delivery failed.");
    return Response.json(
      { error: "Registration is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
