import { verifyEmailToken } from "../../../../lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function verify(request: Request) {
  let token: string | null = null;
  const url = new URL(request.url);
  token = url.searchParams.get("token");

  if (!token && request.method === "POST") {
    try {
      const body: unknown = await request.json();
      if (body && typeof body === "object" && "token" in body && typeof body.token === "string") {
        token = body.token;
      }
    } catch {
      token = null;
    }
  }

  if (!token) {
    return Response.json({ error: "A verification token is required." }, { status: 400 });
  }

  const account = await verifyEmailToken(token);
  if (!account) {
    return Response.json(
      { error: "This verification link is invalid or has expired." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json(
    { ok: true, account: { id: account.id, username: account.username, email: account.email } },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET(request: Request) {
  return verify(request);
}

export async function POST(request: Request) {
  return verify(request);
}
