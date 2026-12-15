import {
  Bricolage_Grotesque,
  Geist,
  Plus_Jakarta_Sans,
} from "next/font/google";
import localFont from "next/font/local";

// The seven families of PRD §14.1. Each sets a CSS variable; globals.css maps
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

// RTL titles (Bricolage's role in LTR).
// shortcut: .otf as given by the owner, convert to woff2 with Yekan (0E.7).
const rokh = localFont({
  src: "../fonts/Rokh-Regular.otf",
  weight: "400",
  variable: "--font-rokh",
  preload: false,
});

// RTL price numbers (Jakarta's role in LTR).
// shortcut: .ttf as given by the owner, convert to woff2 with Yekan (0E.7).
const peyda = localFont({
  src: "../fonts/Peyda-Regular.ttf",
  weight: "400",
  variable: "--font-peyda",
  preload: false,
});

// Every number on RTL phones (owner, 2026-12-15): Doran (the owner's "Pro"
// family) as a digits-only face, put first in each RTL stack on phones
// (globals.css), so any digit in any text picks it up.
const doranDigits = localFont({
  src: "../fonts/Doran-Regular.woff2",
  weight: "400",
  variable: "--font-doran-digits",
  preload: false,
  // No fallback face: an Arial fallback has no unicode-range, so it would
  // catch every letter before Yekan Bakh.
  adjustFontFallback: false,
  declarations: [
    // Latin, Arabic-Indic and Persian digits, and the Arabic decimal and
    // thousands separators.
    { prop: "unicode-range", value: "U+0030-0039, U+0660-066C, U+06F0-06F9" },
  ],
});

export const fontVariables = [
  geist,
  bricolage,
  jakarta,
  yekan,
  rokh,
  peyda,
  doranDigits,
]
  .map((font) => font.variable)
  .join(" ");
