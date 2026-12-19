"use client";

/** Marks `<html data-session>` before the first paint when someone is signed
 * in. The pages are static, so this is how CSS picks between the two versions
 * `ByViewer` renders (`[data-viewer]` in globals.css). */
export function SessionScript() {
  return (
    <script
      // Only the server's copy ever runs; React warns about a live script it
      // renders in the browser (Next guide "Preventing flash before hydration").
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{
        __html:
          'if(/(^|; )csrf_token=/.test(document.cookie))document.documentElement.dataset.session=""',
      }}
    />
  );
}
