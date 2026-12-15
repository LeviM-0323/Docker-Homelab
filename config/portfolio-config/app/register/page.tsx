import type { Metadata } from "next";
import { SubpageFooter, SubpageHeader } from "../_components/subpage-chrome";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = {
  title: "Create an account — Levi McLean's World",
  robots: { index: false, follow: false },
};

export default function RegisterPage() {
  return (
    <>
      <SubpageHeader />
      <main className="route-main">
        <p className="route-kicker">PRIVATE AREA</p>
        <h1 className="route-title">Create an account</h1>
        <p className="route-intro">Register, verify your email, then sign in.</p>
        <RegisterForm />
        <p className="route-backlink">
          Already registered? <a href="/login">Sign in</a>
        </p>
      </main>
      <SubpageFooter />
    </>
  );
}
