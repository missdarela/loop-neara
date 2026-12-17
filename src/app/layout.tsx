import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Geist, Geist_Mono } from "next/font/google";
import { AuthProvider } from "@/components/auth/AuthContext";
import { AgeConfirmationGate } from "@/components/auth/AgeConfirmationGate";
import { SiteHeader } from "@/components/SiteHeader";
import { AnonBanner } from "@/components/AnonBanner";
import { SiteChromeGate } from "@/components/SiteChromeGate";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { THEME_STORAGE_KEY } from "@/components/theme/theme-key";
import "./globals.css";

/**
 * Applies the persisted theme before first paint to avoid a flash of the
 * wrong palette. Mirrors ThemeProvider's storage key; dark is the default.
 */
const themeInitScript = `try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t}}catch(e){}`;

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  applicationName: "FYND",
  title: {
    default: "FYND",
    template: "%s | FYND",
  },
  description: "Discover, create and share what is near with FYND.",
  icons: {
    icon: [
      {
        url: "/assets/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        url: "/assets/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
    apple: [
      {
        url: "/assets/icons/icon-180.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#0B0B0B",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Script
          id="theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: themeInitScript }}
        />
        <ThemeProvider>
          <AuthProvider>
            <SiteChromeGate>
              <SiteHeader />
            </SiteChromeGate>
            {children}
            <SiteChromeGate>
              <AnonBanner />
            </SiteChromeGate>
            <AgeConfirmationGate />
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
