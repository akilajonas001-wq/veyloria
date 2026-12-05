import { Cinzel, Manrope, Cormorant_Garamond } from "next/font/google";
import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import "./globals.css";

const cinzel = Cinzel({ subsets: ["latin"], variable: "--font-cinzel", display: "swap", weight: ["400", "500", "600", "700"] });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });
const cormorant = Cormorant_Garamond({ subsets: ["latin"], variable: "--font-cormorant", display: "swap", weight: ["400", "500", "600", "700"] });

const TITLE_FONT_QUERY = [
  "Cinzel:wght@400;600;700",
  "Cinzel+Decorative:wght@400;700",
  "Cormorant+Garamond:wght@400;600;700",
  "Playfair+Display:wght@400;600;700",
  "EB+Garamond:wght@400;600;700",
  "Uncial+Antiqua",
  "MedievalSharp",
  "Metamorphous",
  "Pirata+One",
  "Grenze+Gotisch:wght@400;600;700",
  "Nosifer",
  "Creepster",
  "Eater",
  "Tangerine:wght@400;700",
  "Great+Vibes",
  "Parisienne",
  "Allura",
  "Orbitron:wght@400;600;700",
  "Rajdhani:wght@400;600;700",
  "Exo+2:wght@400;600;700",
  "Space+Grotesk:wght@400;600;700",
  "Montserrat:wght@400;600;700",
  "Raleway:wght@400;600;700",
  "Bebas+Neue",
  "Audiowide",
  "Chakra+Petch:wght@400;600",
  "Michroma",
  "Syncopate:wght@400;700",
  "Rubik+Glitch",
  "Press+Start+2P",
  "VT323",
  "Almendra:wght@400;700",
  "Fondamento",
  "Sancreek",
  "Luxurious+Roman",
  "Abril+Fatface",
  "Bodoni+Moda:wght@400;600",
  "Yeseva+One",
  "UnifrakturMaguntia",
  "Metal+Mania",
  "Italiana",
  "Poiret+One",
  "Bungee",
  "Monoton",
].map((f) => `family=${f}`).join("&");

export const metadata: Metadata = {
  title: {
    default: "Veyloria — Um universo de histórias",
    template: "%s · Veyloria",
  },
  description: "Crie seu personagem, encontre jogadores e escreva sua própria aventura.",
  applicationName: "Veyloria",
  keywords: ["RPG", "RPG social", "interpretação", "personagens", "Veyloria"],
};

export const viewport: Viewport = {
  themeColor: "#060812",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className={`${cinzel.variable} ${manrope.variable} ${cormorant.variable}`} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href={`https://fonts.googleapis.com/css2?${TITLE_FONT_QUERY}&display=swap`}
        />
      </head>
      <body>
        {children}
        <Toaster
          theme="dark"
          position="bottom-right"
          toastOptions={{
            style: {
              background: "#11162a",
              border: "1px solid rgba(196,181,253,.18)",
              color: "#e7e9f6",
              boxShadow: "0 20px 50px -20px rgba(0,0,0,.9)",
            },
          }}
        />
      </body>
    </html>
  );
}
