import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { RegisterSW } from "@/components/RegisterSW";
import { ThemeSync } from "@/components/ThemeControls";
import { THEME_SCRIPT } from "@/lib/theme";
import "./theme.css";
import "./globals.css";

// All UI text: headings, HUD numbers and buttons at 700, body at 400, emphasis at 500/600.
// Space Grotesk is a variable font (300–700), so no weight list is needed.
const sans = Space_Grotesk({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-space-grotesk",
});

// Code listings only.
const mono = JetBrains_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  title: "CodeStreak",
  description: "Train to review AI-written Python code.",
  icons: { apple: "/icons/apple-touch-icon.png" },
};

// viewport-fit=cover makes env(safe-area-inset-*) report real values on notched phones.
// Theme colours mirror --color-bg in src/app/theme.css.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f3ff" },
    { media: "(prefers-color-scheme: dark)", color: "#15122b" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // data-theme is set before paint by the head script; React must not fight it on hydration.
    <html
      lang="en"
      className={`${sans.variable} ${mono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <ThemeSync />
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
