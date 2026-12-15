import { SubpageFooter, SubpageHeader } from "../_components/subpage-chrome";
import { verifyEmailToken } from "../../lib/auth";

export const dynamic = "force-dynamic";

export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const account = token ? await verifyEmailToken(token) : null;

  return (
    <>
      <SubpageHeader />
      <main className="route-main">
        <p className="route-kicker">EMAIL VERIFICATION</p>
        <h1 className="route-title">{account ? "Email verified." : "Verification unavailable."}</h1>
        <p className="route-intro">
          {account
            ? "Your email is verified. You can now sign in."
            : "This verification link is invalid or has expired."}
        </p>
        <p className="route-backlink"><a href="/login">Sign in</a></p>
      </main>
      <SubpageFooter />
    </>
  );
}
