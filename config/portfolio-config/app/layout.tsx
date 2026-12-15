import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Levi McLean's World — Projects & Experiments",
  description:
    "Levi McLean's little corner of the internet: projects, tinkering, and notes.",
  openGraph: {
    title: "Levi McLean's World — Projects & Experiments",
    description:
      "Levi McLean's little corner of the internet: projects, tinkering, and notes.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
