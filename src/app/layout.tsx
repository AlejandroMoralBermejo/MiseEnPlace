import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible, Lora, Outfit, Plus_Jakarta_Sans } from "next/font/google";
import { cookies } from "next/headers";
import { InstallPromptCapture } from "@/components/InstallPromptCapture";
import { APPEARANCE_COOKIE, appearanceAttributes, decodeAppearance } from "@/lib/appearance";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
});

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
});

// Optional typefaces: not preloaded, so only devices that pick one download it.
const lora = Lora({
  subsets: ["latin"],
  variable: "--font-lora",
  preload: false,
});

const atkinson = Atkinson_Hyperlegible({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-atkinson",
  preload: false,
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

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const appearance = decodeAppearance((await cookies()).get(APPEARANCE_COOKIE)?.value);
  const fontVariables = [jakarta, outfit, lora, atkinson].map((font) => font.variable).join(" ");

  return (
    <html lang="es" {...appearanceAttributes(appearance)}>
      <body className={`${fontVariables} font-sans antialiased`}>
        <InstallPromptCapture />
        {children}
      </body>
    </html>
  );
}
