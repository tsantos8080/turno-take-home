import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "USPS Label Desk",
  description: "Create and reprint domestic USPS test labels.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
