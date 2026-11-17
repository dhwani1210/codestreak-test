import type { Metadata } from "next";
import { RegisterSW } from "@/components/RegisterSW";
import "./theme.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "CodeStreak",
  description: "Train to review AI-written Python code.",
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
