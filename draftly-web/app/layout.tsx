import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Draftly — Documentation that keeps up with your code",
  description:
    "Draftly is an autonomous documentation engineering platform that keeps your documentation synchronized with your product.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html className="dark" lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
