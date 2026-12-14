import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { AuthProvider } from "@/components/auth-provider";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: {
    default: "Quanh Đây — Khám phá địa điểm quanh bạn",
    template: "%s | Quanh Đây",
  },
  description: "Tìm quán ăn, cà phê và dịch vụ địa phương tại Ocean Park, Gia Lâm.",
  applicationName: "Quanh Đây",
  openGraph: {
    type: "website",
    locale: "vi_VN",
    siteName: "Quanh Đây",
    title: "Quanh Đây — Khám phá địa điểm quanh bạn",
    description: "Tìm quán ngon và địa điểm địa phương tại Ocean Park, Gia Lâm.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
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
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <NextIntlClientProvider locale={locale} messages={messages}>
            <AuthProvider>
              {children}
              <Toaster closeButton position="top-center" richColors />
            </AuthProvider>
          </NextIntlClientProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
