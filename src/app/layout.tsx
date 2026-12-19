import type { Metadata, Viewport } from "next";
import { Inter, Source_Serif_4, JetBrains_Mono, Caveat } from "next/font/google";
import { Suspense } from "react";
import { Nav } from "@/components/Nav";
import { FooterQuote } from "@/components/posters/FooterQuote";
import { Doodles } from "@/components/doodles/Doodles";
import { DuckBuddy } from "@/components/doodles/DuckBuddy";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const serif = Source_Serif_4({ variable: "--font-serif", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-mono", subsets: ["latin"] });
const hand = Caveat({ variable: "--font-hand", subsets: ["latin"], weight: ["700"] });

export const metadata: Metadata = {
  title: "Jaanu",
  description: "Personal placement-prep mentor",
  appleWebApp: { capable: true, title: "Jaanu", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1a1815",
  viewportFit: "cover",
};

// Applied before paint so the saved theme never flashes.
const themeScript = `try{var t=localStorage.getItem('theme');if(t){document.documentElement.dataset.theme=t;if(t==='paper')document.querySelector('meta[name=theme-color]')?.setAttribute('content','#f6f2e9')}}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${inter.variable} ${serif.variable} ${mono.variable} ${hand.variable} h-full`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full">
        <Doodles />
        <Nav />
        <main className="mx-auto w-full max-w-4xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">{children}</main>
        <Suspense>
          <FooterQuote />
        </Suspense>
        <DuckBuddy />
      </body>
    </html>
  );
}
