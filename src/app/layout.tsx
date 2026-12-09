import type { Metadata } from "next";
import { APP_METADATA } from "@/core/domain";
import "./globals.css";

export const metadata: Metadata = {
  title: `${APP_METADATA.displayName} — Mock API Studio`,
  description: APP_METADATA.description,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
