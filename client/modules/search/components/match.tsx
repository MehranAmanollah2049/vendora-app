import { normalizeSearch } from "~/lib/normalize-search";

/** `text` with the start of every word that `q` matches in bold. */
export function Match({ text, q }: { text: string; q: string }) {
  const words = normalizeSearch(q).split(" ").filter(Boolean);
  // Words at the odd places, what is between them at the even ones.
  return text.split(/([\p{L}\p{M}\p{N}]+)/u).map((part, i) => {
    const own = i % 2 === 1 ? normalizeSearch(part) : "";
    const hit = Math.max(
      0,
      ...words.filter((w) => own.startsWith(w)).map((w) => w.length),
    );
    if (hit === 0) return part;
    // Accents make the two lengths differ: then the whole word.
    const end = own.length === part.length ? hit : part.length;
    return (
      <span key={i}>
        <b className="text-foreground font-bold">{part.slice(0, end)}</b>
        {part.slice(end)}
      </span>
    );
  });
}
