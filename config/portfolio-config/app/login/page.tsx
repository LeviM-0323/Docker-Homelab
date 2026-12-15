import type { Metadata } from "next";
import { SubpageFooter, SubpageHeader } from "../_components/subpage-chrome";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Sign in — Levi McLean's World",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <>
      <SubpageHeader />
      <main className="route-main">
        <p className="route-kicker">PRIVATE AREA</p>
        <h1 className="route-title">Sign in</h1>
        <p className="route-intro">The front door for the parts of this site that are just for me.</p>
        <LoginForm />
        <p className="route-backlink">
          New here? <a href="/register">Create an account</a>
        </p>
      </main>
      <SubpageFooter />
    </>
  );
}
