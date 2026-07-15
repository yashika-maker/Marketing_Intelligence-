import type { Metadata } from "next";
import { Inter, Space_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AuroraBackdrop } from "@/components/layout/aurora-backdrop";

const body = Inter({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});

const display = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Drishti · MarketSutra",
  description: "Daily topic intelligence — ranked, verified, and per-client.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`h-full antialiased ${body.variable} ${display.variable} ${mono.variable}`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <AuroraBackdrop />
        {children}
      </body>
    </html>
  );
}
