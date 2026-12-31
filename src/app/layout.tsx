import type { Metadata, Viewport } from "next";
import { Outfit, Plus_Jakarta_Sans } from "next/font/google";
import { InstallPromptCapture } from "@/components/InstallPromptCapture";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
});

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
});

export const metadata: Metadata = {
  title: "Copelia - La casa, organizada entre todos",
  description: "Comidas, compra, inventario, tareas y regalos de casa en un solo sitio.",
  applicationName: "Copelia",
  appleWebApp: {
    capable: true,
    title: "Copelia",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: "#f2f5fb",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className={`${jakarta.variable} ${outfit.variable} font-sans antialiased`}>
        <InstallPromptCapture />
        {children}
      </body>
    </html>
  );
}
