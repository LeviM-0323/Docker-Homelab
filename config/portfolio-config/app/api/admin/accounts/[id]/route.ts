import {
  accountById,
  accountFromSession,
  accountToken,
  deleteAccount,
  isAdmin,
  updateAccount,
} from "../../../../../lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function adminAccount(request: Request) {
  const account = await accountFromSession(accountToken(request));
  return account && isAdmin(account) ? account : null;
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    if (!(await adminAccount(request))) {
      return Response.json({ error: "Admin access required." }, { status: 403 });
    }

    const id = Number((await params).id);
    if (!Number.isInteger(id) || id < 1) {
      return Response.json({ error: "Account not found." }, { status: 404 });
    }
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") {
      return Response.json({ error: "Account details are required." }, { status: 400 });
    }
    const email = "email" in body ? body.email : undefined;
    if (typeof email !== "string" || email.trim() === "") {
      return Response.json({ error: "Provide an email." }, { status: 400 });
    }

    const account = await updateAccount(id, { email: email.trim() });
    return account
      ? Response.json(account, { headers: { "Cache-Control": "no-store" } })
      : Response.json({ error: "Account not found." }, { status: 404 });
  } catch (error) {
    console.error("Admin account update failed.", error);
    return Response.json({ error: "Account service is temporarily unavailable." }, { status: 503 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    if (!(await adminAccount(request))) {
      return Response.json({ error: "Admin access required." }, { status: 403 });
    }

    const id = Number((await params).id);
    const body: unknown = await request.json().catch(() => null);
    const password =
      body && typeof body === "object" && "password" in body && typeof body.password === "string"
        ? body.password
        : "";
    if (!Number.isInteger(id) || id < 1 || !password) {
      return Response.json({ error: "Password confirmation is required." }, { status: 400 });
    }
    if (!(await accountById(id))) {
      return Response.json({ error: "Account not found." }, { status: 404 });
    }
    const admin = await adminAccount(request);
    if (!admin || !(await deleteAccount(admin.id, id, password))) {
      return Response.json({ error: "Password confirmation failed." }, { status: 401 });
    }
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("Admin account deletion failed.", error);
    return Response.json({ error: "Account service is temporarily unavailable." }, { status: 503 });
  }
}
