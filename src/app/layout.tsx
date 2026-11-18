import type { Metadata, Viewport } from "next";
import { Fredoka, JetBrains_Mono, Lexend } from "next/font/google";
import { RegisterSW } from "@/components/RegisterSW";
import { ThemeSync } from "@/components/ThemeControls";
import { THEME_SCRIPT } from "@/lib/theme";
import "./theme.css";
import "./globals.css";

// Headings, HUD numbers and buttons: rounded and game-like.
const display = Fredoka({
  weight: ["600", "700"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-fredoka",
});

// Body and question text: friendly and very readable.
const body = Lexend({
  weight: ["400", "600"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-lexend",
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
      className={`${display.variable} ${body.variable} ${mono.variable} h-full antialiased`}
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
