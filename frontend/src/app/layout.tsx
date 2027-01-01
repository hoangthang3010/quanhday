import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { AuthProvider } from "@/components/auth-provider";
import { BackToTopButton } from "@/components/back-to-top-button";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: SITE_URL,
  title: {
    default: "Quanh Đây — Quán ăn, cửa hàng và dịch vụ quanh đây",
    template: "%s | Quanh Đây",
  },
  description:
    "Khám phá quán ăn, cà phê, cửa hàng và dịch vụ gần bạn tại Vinhomes Ocean Park, Gia Lâm. Xem menu, giá, giờ mở cửa và chỉ đường.",
  applicationName: SITE_NAME,
  category: "local business discovery",
  manifest: "/manifest.webmanifest",
  keywords: [
    "quán ăn Ocean Park",
    "địa điểm Ocean Park",
    "cà phê Vinhomes Ocean Park",
    "dịch vụ quanh đây",
    "menu quán ăn",
  ],
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    shortcut: ["/icon.svg"],
  },
  openGraph: {
    type: "website",
    locale: "vi_VN",
    siteName: SITE_NAME,
    title: "Quanh Đây — Quán ăn, cửa hàng và dịch vụ quanh đây",
    description:
      "Khám phá quán ăn, cà phê và dịch vụ tại Vinhomes Ocean Park, Gia Lâm. Xem menu, giá và chỉ đường.",
    url: SITE_URL,
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Quanh Đây" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Quanh Đây — Quán ăn, cửa hàng và dịch vụ quanh đây",
    description: "Khám phá địa điểm, xem menu và tìm đường tại Ocean Park, Gia Lâm.",
    images: ["/opengraph-image"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f26a21",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html lang={locale} suppressHydrationWarning>
      <body className="min-h-screen bg-background pb-20 font-sans text-foreground antialiased sm:pb-0">
        <Script id="google-tag-manager-data-layer" strategy="beforeInteractive">
          {`window.dataLayer = window.dataLayer || [];
window.dataLayer.push({'gtm.start': new Date().getTime(), event: 'gtm.js'});
function gtag(){window.dataLayer.push(arguments);}
gtag('js', new Date());`}
        </Script>
        <Script
          async
          src="https://www.googletagmanager.com/gtm.js?id=GTM-WSCKFSM7"
          strategy="afterInteractive"
        />
        <ThemeProvider attribute="class" defaultTheme="light">
          <NextIntlClientProvider locale={locale} messages={messages}>
            <AuthProvider>
              {children}
              <BackToTopButton />
              <MobileBottomNav />
              <Toaster closeButton position="top-center" richColors />
            </AuthProvider>
          </NextIntlClientProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
