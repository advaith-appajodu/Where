import type { Metadata } from "next";
import { DM_Sans } from "next/font/google";
import { AuthProvider } from "@/components/AuthProvider";
import "mapbox-gl/dist/mapbox-gl.css";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Where?",
  description: "Decide in under 10 seconds — ranked picks + map.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={dmSans.variable}>
      <body className="min-h-screen bg-gray-50 text-gray-900 font-[var(--font-dm-sans)]">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
