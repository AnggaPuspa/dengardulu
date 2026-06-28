import type { Metadata } from "next";
import { Sofia_Sans, Inter } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const sofiaSans = Sofia_Sans({
  subsets: ["latin"],
  variable: "--font-sofia",
  weight: ["400", "500", "700"],
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  manifest: "/manifest.json",
  title: "DengarDulu — Dengar Dulu, Jawab Kemudian",
  description:
    "Asisten AI keamanan untuk penipuan pesan suara di Indonesia. Teruskan pesan suara WhatsApp yang mencurigakan, dapatkan verdict + pertanyaan verifikasi pribadi dalam 15 detik. Ditenagai AI Qwen + Whisper.",
  keywords: [
    "Indonesia",
    "penipuan",
    "scam",
    "deepfake",
    "voice",
    "WhatsApp",
    "Qwen",
    "Whisper",
    "AI",
    "fintech",
    "fraud",
  ],
  authors: [{ name: "DengarDulu Team" }],
  openGraph: {
    title: "DengarDulu — Perisai AI Penipuan Suara untuk Indonesia",
    description:
      "Teruskan pesan suara yang mencurigakan. Dapatkan verdict AI + pertanyaan verifikasi dalam 15 detik.",
    siteName: "DengarDulu",
    locale: "id_ID",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "DengarDulu — Perisai AI Penipuan Suara untuk Indonesia",
    description:
      "Teruskan pesan suara yang mencurigakan. Dapatkan verdict AI + pertanyaan verifikasi dalam 15 detik.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${sofiaSans.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        <script
          dangerouslySetInnerHTML={{
            __html: `if('serviceWorker' in navigator){navigator.serviceWorker.register('/sw.js')}`,
          }}
        />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[200] focus:rounded-full focus:bg-[var(--color-ink)] focus:text-[var(--color-canvas)] focus:px-6 focus:py-3 focus:text-sm focus:font-medium"
        >
          Skip to content
        </a>
        <TooltipProvider>
          {children}
        </TooltipProvider>
        <Toaster position="bottom-center" />
      </body>
    </html>
  );
}
