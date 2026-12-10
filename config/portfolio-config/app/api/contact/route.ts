import { sendContactEmail } from "../../../lib/contact-mail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const emailPattern =
  /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i;

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 16_384) {
    return Response.json({ error: "Your message is too long." }, { status: 413 });
  }

  let body: unknown;
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > 16_384) {
      return Response.json({ error: "Your message is too long." }, { status: 413 });
    }
    body = JSON.parse(text);
  } catch {
    return Response.json(
      { error: "Enter your name, email, and message." },
      { status: 400 },
    );
  }

  if (
    !body ||
    typeof body !== "object" ||
    !("name" in body) ||
    !("email" in body) ||
    !("message" in body) ||
    typeof body.name !== "string" ||
    typeof body.email !== "string" ||
    typeof body.message !== "string"
  ) {
    return Response.json(
      { error: "Enter your name, email, and message." },
      { status: 400 },
    );
  }

  const name = body.name.trim();
  const email = body.email.trim();
  const message = body.message.trim();
  if (
    name.length < 2 ||
    name.length > 100 ||
    /[\u0000-\u001f\u007f]/.test(name) ||
    email.length > 254 ||
    !emailPattern.test(email) ||
    message.length < 10 ||
    message.length > 5_000
  ) {
    return Response.json(
      { error: "Check your name, email address, and message." },
      { status: 400 },
    );
  }

  try {
    await sendContactEmail({ name, email, message });
    return Response.json(
      { ok: true, message: "Thanks for reaching out. Your message has been sent." },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Contact message could not be sent.", error);
    return Response.json(
      { error: "Your message could not be sent right now. Please try again later." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
