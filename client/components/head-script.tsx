"use client";

/** Code that runs before the first paint. */
export function HeadScript({ code }: { code: string }) {
  return (
    <script
      // Only the server's copy ever runs; React warns about a live script it
      // renders in the browser (Next guide "Preventing flash before hydration").
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: code }}
    />
  );
}
