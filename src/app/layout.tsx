import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AuthProvider } from "@/components/auth/AuthContext";
import { SiteHeader } from "@/components/SiteHeader";
import { AnonBanner } from "@/components/AnonBanner";
import {
  ThemeProvider,
  THEME_STORAGE_KEY,
} from "@/components/theme/ThemeProvider";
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
  title: {
    default: "LOOP NEARA",
    template: "%s | LOOP NEARA",
  },
  description: "LOOP NEARA — discover, create, and share what is near.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <ThemeProvider>
          <AuthProvider>
            <SiteHeader />
            {children}
            <AnonBanner />
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
