import { createSession, sessionCookie, signInWithStatus } from "../../../../lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Enter your username and password." }, { status: 400 });
  }

  if (
    !body ||
    typeof body !== "object" ||
    !("identifier" in body) ||
    !("password" in body) ||
    typeof body.identifier !== "string" ||
    typeof body.password !== "string" ||
    body.identifier.trim() === "" ||
    body.password === ""
  ) {
    return Response.json({ error: "Enter your username and password." }, { status: 400 });
  }

  try {
    const result = await signInWithStatus(body.identifier.trim(), body.password);
    if (result.status === "invalid") {
      return Response.json(
        { error: "That username or password was not correct." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (result.status === "unverified") {
      return Response.json(
        { error: "Verify your email address before signing in." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const token = await createSession(result.account.id);
    return Response.json(
      { ok: true },
      {
        headers: {
          "Cache-Control": "no-store",
          "Set-Cookie": sessionCookie(token),
        },
      },
    );
  } catch {
    console.error("Login failed because the account service is unavailable.");
    return Response.json(
      { error: "Sign in is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
