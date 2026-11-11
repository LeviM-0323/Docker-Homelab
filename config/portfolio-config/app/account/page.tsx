import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { accountFromSession, sessionCookieName } from "../../lib/auth";
import { LogoutButton } from "./logout-button";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const cookieStore = await cookies();
  let account;
  try {
    account = await accountFromSession(cookieStore.get(sessionCookieName())?.value);
  } catch {
    return (
      <main className="route-main account-main">
        <p className="route-kicker">PRIVATE AREA</p>
        <h1 className="route-title">Account unavailable.</h1>
        <p className="route-intro">
          The account service is temporarily unavailable. Try again in a moment.
        </p>
      </main>
    );
  }
  if (!account) {
    redirect("/login");
  }

  return (
    <>
      <main className="route-main account-main">
        <p className="route-kicker">PRIVATE AREA</p>
        <h1 className="route-title">Welcome in.</h1>
        <p className="route-intro">
          This is the quiet side of Levi McLean&apos;s World. There&apos;s not much here yet, which is sort of the point.
        </p>
        <dl className="detail-list">
          <div><dt>Username</dt><dd>{account.username}</dd></div>
          <div><dt>Email</dt><dd>{account.email}</dd></div>
        </dl>
        <p className="route-actions">
          <LogoutButton />
          {account.username.toLowerCase() === "admin" ? (
            <a href="/admin">Open admin page</a>
          ) : null}
        </p>
      </main>
    </>
  );
}
