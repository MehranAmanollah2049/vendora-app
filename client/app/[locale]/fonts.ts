import {
  Bricolage_Grotesque,
  Geist,
  Plus_Jakarta_Sans,
} from "next/font/google";
import localFont from "next/font/local";

// The five families of PRD §14.1. Each sets a CSS variable; globals.css maps
// them to --font-sans / --font-display / --font-price per direction.

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-bricolage",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-jakarta",
});

// shortcut: the owner's .ttf files as is (~80 KB each), convert to woff2
// (PRD §11) once a converter is allowed on this machine.
const yekan = localFont({
  // Regular only: RTL text uses no font weights (owner, globals.css).
  src: "../fonts/YekanBakh-Regular.ttf",
  weight: "400",
  variable: "--font-yekan",
  // Only RTL pages use it; don't preload it on English pages.
  preload: false,
});

// RTL titles and prices (the roles of Bricolage and Jakarta in LTR).
// shortcut: .ttf as given by the owner, convert to woff2 with Yekan (0E.7).
const morabba = localFont({
  src: "../fonts/Morabba-Regular.ttf",
  weight: "400",
  variable: "--font-morabba",
  preload: false,
});

export const fontVariables = [geist, bricolage, jakarta, yekan, morabba]
  .map((font) => font.variable)
  .join(" ");
