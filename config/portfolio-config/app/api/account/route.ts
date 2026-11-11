import { accountFromSession, accountToken } from "../../../lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const account = await accountFromSession(accountToken(request));
    if (!account) {
      return Response.json({ error: "Sign in required." }, { status: 401 });
    }
    return Response.json(account, { headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("Account lookup failed because the account service is unavailable.");
    return Response.json(
      { error: "Account service is temporarily unavailable." },
      { status: 503 },
    );
  }
}
