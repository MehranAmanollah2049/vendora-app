import {
  Bricolage_Grotesque,
  Geist,
  Plus_Jakarta_Sans,
} from "next/font/google";
import localFont from "next/font/local";

// The faces of PRD §14.1. Each sets a CSS variable; globals.css maps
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

// RTL titles (Bricolage's role in LTR): the Bold file, set as the 400 face
// because RTL text uses no font weights (owner, 2026-12-15).
// shortcut: .otf as given by the owner, convert to woff2 with Yekan (0E.7).
const rokh = localFont({
  src: "../fonts/Rokh-Bold.otf",
  weight: "400",
  variable: "--font-rokh",
  preload: false,
});

// Every RTL number is Yekan Bakh (owner, 2026-12-15), titles included: its
// Bold file, as bold as Rokh (owner, 2026-12-21), as a digits-only face that
// leads the Rokh stack (globals.css).
const yekanDigits = localFont({
  src: "../fonts/YekanBakh-Bold.ttf",
  weight: "400",
  variable: "--font-yekan-digits",
  preload: false,
  // No fallback face: an Arial fallback has no unicode-range, so it would
  // catch every letter before Rokh.
  adjustFontFallback: false,
  declarations: [
    // Latin, Arabic-Indic and Persian digits, and the Arabic decimal and
    // thousands separators.
    { prop: "unicode-range", value: "U+0030-0039, U+0660-066C, U+06F0-06F9" },
  ],
});

// RTL price numbers (Jakarta's role in LTR): the Bold file, set as the 400
// face like Rokh. shortcut: .ttf, convert to woff2 with the others (0E.7).
const yekanBold = localFont({
  src: "../fonts/YekanBakh-Bold.ttf",
  weight: "400",
  variable: "--font-yekan-bold",
  preload: false,
});

// The big RTL digits of the 404 and 500 pages (owner, 2026-12-19), also set as
// the 400 face.
const yekanHeavy = localFont({
  src: "../fonts/YekanBakh-Heavy.woff2",
  weight: "400",
  variable: "--font-yekan-heavy",
  preload: false,
});

export const fontVariables = [
  geist,
  bricolage,
  jakarta,
  yekan,
  rokh,
  yekanDigits,
  yekanBold,
  yekanHeavy,
]
  .map((font) => font.variable)
  .join(" ");
