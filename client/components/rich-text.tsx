import type { ReactNode } from "react";

/** `**bold**`; everything else is plain text, HTML too. */
const inline = (text: string): ReactNode[] =>
  text.split(/\*\*(.+?)\*\*/).map((part, i) =>
    i % 2 ? (
      <strong key={i} className="text-foreground font-semibold">
        {part}
      </strong>
    ) : (
      part
    ),
  );

/** A seller's text in the small Markdown we take (PRD §6): paragraphs, `- `
 * lists and bold. It makes elements, never HTML, so there is nothing to
 * sanitize. Each block reads in its own language's direction. */
export function RichText({ text }: { text: string }) {
  return text
    .trim()
    .split(/\n{2,}/)
    .map((block, i) => {
      const lines = block.split("\n");
      return lines.every((line) => line.startsWith("- ")) ? (
        <ul key={i} dir="auto" className="list-disc ps-5">
          {lines.map((line, n) => (
            <li key={n}>{inline(line.slice(2))}</li>
          ))}
        </ul>
      ) : (
        <p key={i} dir="auto" className="whitespace-pre-line">
          {inline(block)}
        </p>
      );
    });
}
