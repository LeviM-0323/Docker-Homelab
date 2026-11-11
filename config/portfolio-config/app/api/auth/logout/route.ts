import { accountToken, clearedSessionCookie, deleteSession } from "../../../../lib/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  await deleteSession(accountToken(request));

  return new Response(null, {
    status: 204,
    headers: {
      "Cache-Control": "no-store",
      "Set-Cookie": clearedSessionCookie(),
    },
  });
}
