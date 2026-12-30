import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Night-shift handover",
  description: "Action-first handover for the hotel morning manager",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
