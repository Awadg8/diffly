import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { AuthProvider } from "@/components/providers/auth-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Diffly — Website Change Management", template: "%s · Diffly" },
  applicationName: "Diffly",
  description: "A centralized platform to capture, track, organize and manage website change requests.",
  // Link previews need full addresses.
  metadataBase: process.env.APP_URL ? new URL(process.env.APP_URL) : undefined,
  openGraph: { siteName: "Diffly", type: "website" },
  twitter: { card: "summary_large_image" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#111111" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <body className="font-sans">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <AuthProvider>{children}</AuthProvider>
          <Toaster
            position="bottom-right"
            toastOptions={{
              unstyled: true,
              classNames: {
                toast:
                  "flex w-80 items-center gap-2 rounded-lg border bg-bg px-3 py-2.5 font-sans text-sm text-fg shadow-pop [&_[data-icon]]:text-muted",
                error: "[&_[data-icon]]:text-danger",
                success: "[&_[data-icon]]:text-success",
              },
            }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
