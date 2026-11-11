import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { accountFromSession, isAdmin, listAccounts, sessionCookieName } from "../../lib/auth";
import { AccountManagement } from "./account-management";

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
  if (!isAdmin(account)) {
    redirect("/account");
  }
  let accounts;
  try {
    accounts = await listAccounts();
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

  return (
    <main className="route-main account-main">
      <p className="route-kicker">ADMIN</p>
      <h1 className="route-title">The controls.</h1>
      <p className="route-intro">Account changes live here. Take care with the delete button.</p>
      <AccountManagement accounts={accounts} />
      <p className="route-backlink"><a href="/account">Back to account</a></p>
    </main>
  );
}
