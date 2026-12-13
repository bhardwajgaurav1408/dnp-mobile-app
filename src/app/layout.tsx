import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Rethink_Sans, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";

const rethinkSans = Rethink_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-rethink-sans",
  display: "swap",
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-noto-devanagari",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://app.dailynewspointers.in"),
  title: "Daily News Pointers — 4-Pointer India News App",
  description:
    "India & global news decoded into crisp, verified 45-second 4-Pointer briefs, daily quiz, audio digest, and YouTube explainers.",
  manifest: "/manifest.webmanifest",
  openGraph: {
    title: "Daily News Pointers — 4-Pointer India News App",
    description:
      "India & global news decoded into crisp, verified 45-second 4-Pointer briefs, daily quiz, audio digest, and YouTube explainers.",
    url: "https://app.dailynewspointers.in",
    siteName: "Daily News Pointers",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Daily News Pointers — डेली न्यूज़ पॉइंटर्स",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Daily News Pointers — 4-Pointer India News App",
    description:
      "India & global news decoded into crisp, verified 45-second 4-Pointer briefs, daily quiz, audio digest, and YouTube explainers.",
    images: ["/og-image.png"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "DNP News",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#E21B22",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const oneSignalAppId = process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID || "";
  const oneSignalSafariWebId = process.env.NEXT_PUBLIC_ONESIGNAL_SAFARI_WEB_ID || "";

  return (
    <html
      lang="en"
      className={`${rethinkSans.variable} ${notoDevanagari.variable}`}
    >
      <body className="antialiased bg-[#F4F5F7] text-[#141414]">
        {children}
        {oneSignalAppId && (
          <>
            <Script
              src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js"
              strategy="afterInteractive"
            />
            <Script id="onesignal-init" strategy="afterInteractive">
              {`
                window.OneSignalDeferred = window.OneSignalDeferred || [];
                OneSignalDeferred.push(async function(OneSignal) {
                  await OneSignal.init({
                    appId: ${JSON.stringify(oneSignalAppId)},
                    ${oneSignalSafariWebId ? `safari_web_id: ${JSON.stringify(oneSignalSafariWebId)},` : ""}
                    // Own folder and scope, so it does not replace the offline worker (/sw.js).
                    serviceWorkerPath: "push/onesignal/OneSignalSDKWorker.js",
                    serviceWorkerParam: { scope: "/push/onesignal/" },
                    notifyButton: { enable: false },
                    allowLocalhostAsSecureOrigin: true,
                  });
                });
              `}
            </Script>
          </>
        )}
      </body>
    </html>
  );
}
