import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { accountFromSession, sessionCookieName } from "../../lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const cookieStore = await cookies();
  let account;
  try {
    account = await accountFromSession(cookieStore.get(sessionCookieName())?.value);
  } catch {
    return (
      <main className="route-main account-main">
        <p className="route-kicker">ADMIN</p>
        <h1 className="route-title">Admin area unavailable.</h1>
        <p className="route-intro">
          The account service is temporarily unavailable. Try again in a moment.
        </p>
      </main>
    );
  }
  if (!account) {
    redirect("/login");
  }
  if (account.username.toLowerCase() !== "admin") {
    redirect("/account");
  }

  return (
    <main className="route-main account-main">
      <p className="route-kicker">ADMIN</p>
      <h1 className="route-title">The controls.</h1>
      <p className="route-intro">This is where site-only tools can live later. For now, the door works.</p>
      <p className="route-backlink"><a href="/account">Back to account</a></p>
    </main>
  );
}
