const emailField = /^(From|To|Date|Subject|Cc|Bcc|Sent):\s*(.+)$/i;
const serviceRate = /^(.+?)\s+(\$[\d,.]+)\s+(\$[\d,.]+)\s+(\$[\d,.]+)$/;
const heading =
  /^[A-Z][\p{L}'’/-]*(?:\s+(?:[A-Z][\p{L}'’/-]*|a|an|and|at|for|in|of|the|to|with)){0,8}\??$/u;
const letterDate =
  /^(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s*[\d -]+[—–-]?$/;

type PassageBlock =
  | { kind: "heading" | "text"; text: string }
  | { kind: "email"; fields: string[][] }
  | { kind: "service-rates"; rows: string[][]; caption?: string };

function splitDocuments(context: string, part: number) {
  const documents: string[][] = [];
  for (const paragraph of context.trim().split(/\r?\n(?:[ \t]*\r?\n)+/)) {
    const firstLine = paragraph.split(/\r?\n/, 1)[0].trim();
    const startsDocument =
      part === 7 &&
      (emailField.test(firstLine) ||
        letterDate.test(firstLine) ||
        heading.test(firstLine) ||
        firstLine.startsWith("[Added context]"));
    const previous = documents.at(-1);
    if (!previous || startsDocument) documents.push([paragraph]);
    else previous.push(paragraph);
  }
  return documents;
}

function readBlocks(paragraph: string): PassageBlock[] {
  const lines = paragraph.split(/\r?\n/).map((line) => line.trim());
  const blocks: PassageBlock[] = [];
  const prose: string[] = [];

  function flushProse() {
    if (prose.length === 0) return;
    const text = prose.reduce((body, line, index) => {
      if (index === 0) return line;
      const previous = prose[index - 1];
      const wrap = previous.length >= 45 && !/[.!?;:]$/.test(previous);
      return body + (wrap ? " " : "\n") + line;
    }, "");
    blocks.push({ kind: "text", text });
    prose.length = 0;
  }

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const field = line.match(emailField);
    if (field) {
      flushProse();
      const fields = [field.slice(1)];
      for (
        let next = lines[index + 1]?.match(emailField);
        next;
        next = lines[index + 1]?.match(emailField)
      ) {
        fields.push(next.slice(1));
        index++;
      }
      blocks.push({ kind: "email", fields });
      continue;
    }

    // The legacy transportation passage stores its rate table as OCR text.
    if (
      /^Vehicle Type\s+Per Hour\s+Per Hour\s+Per Day$/i.test(line) &&
      /^\(in the city\)\s+\(outside of the city\)$/i.test(
        lines[index + 1] ?? "",
      ) &&
      serviceRate.test(lines[index + 2] ?? "")
    ) {
      flushProse();
      const previous = blocks.at(-1);
      const caption = previous?.kind === "heading" ? previous.text : undefined;
      if (caption) blocks.pop();
      const rows: string[][] = [];
      index += 2;
      for (
        let row = lines[index]?.match(serviceRate);
        row;
        row = lines[index]?.match(serviceRate)
      ) {
        rows.push(row.slice(1));
        index++;
      }
      index--;
      blocks.push({ kind: "service-rates", rows, caption });
      continue;
    }

    if (
      lines.length > 1 &&
      heading.test(line) &&
      (index === 0 || /^[A-Z ]+$/.test(line))
    ) {
      flushProse();
      blocks.push({ kind: "heading", text: line });
    } else {
      prose.push(line);
    }
  }
  flushProse();
  return blocks;
}

function PassageContent({ block }: { block: PassageBlock }) {
  if (block.kind === "email") {
    return (
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 border-b border-[var(--tm-border)] pb-3 font-sans text-sm">
        {block.fields.map(([label, value], index) => (
          <div key={index} className="contents">
            <dt className="font-semibold text-[var(--tm-ink)]">{label}</dt>
            <dd className="wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
    );
  }
  if (block.kind === "service-rates") {
    return (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs wrap-normal tabular-nums sm:text-sm [&_td]:px-1.5 [&_th]:px-1.5 sm:[&_td]:px-3 sm:[&_th]:px-3">
          {block.caption && (
            <caption className="pb-2 text-left font-bold">
              {block.caption}
            </caption>
          )}
          <thead className="bg-[var(--tm-surface-muted)]">
            <tr className="border-y border-[var(--tm-border)]">
              <th scope="col" className="py-2 text-left">
                Vehicle Type
              </th>
              <th scope="col" className="py-2 text-right">
                Per Hour{" "}
                <span className="block font-normal">(in the city)</span>
              </th>
              <th scope="col" className="py-2 text-right">
                Per Hour{" "}
                <span className="block font-normal">(outside of the city)</span>
              </th>
              <th scope="col" className="py-2 text-right">
                Per Day
              </th>
            </tr>
          </thead>
          <tbody>
            {block.rows.map(([vehicle, ...prices], index) => (
              <tr key={index} className="border-b border-[var(--tm-border)]">
                <th scope="row" className="py-2 text-left font-normal">
                  {vehicle}
                </th>
                {prices.map((price, column) => (
                  <td
                    key={column}
                    className="py-2 text-right whitespace-nowrap"
                  >
                    {price}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (block.kind === "heading") {
    return (
      <h3 className="text-xl leading-snug font-bold text-[var(--tm-ink)]">
        {block.text}
      </h3>
    );
  }
  return <p className="whitespace-pre-line">{block.text}</p>;
}

export function ReadingPracticePassage({
  context,
  part,
}: {
  context: string;
  part: number;
}) {
  return (
    <section
      aria-labelledby="reading-passage-heading"
      className="mb-6 rounded-xl border border-[var(--tm-border)] bg-[var(--tm-surface-muted)] p-3 sm:p-6"
    >
      <h2
        id="reading-passage-heading"
        className="mb-4 font-semibold text-[var(--tm-ink)]"
      >
        Passage
      </h2>
      <div className="space-y-4">
        {splitDocuments(context, part).map((paragraphs, index) => (
          <article
            key={index}
            className="space-y-4 rounded-lg border border-[var(--tm-border)] bg-[var(--tm-surface)] p-4 font-serif text-base leading-relaxed wrap-anywhere text-[var(--tm-ink)] sm:px-7 sm:py-5"
          >
            {paragraphs.flatMap(readBlocks).map((block, blockIndex) => (
              <PassageContent key={blockIndex} block={block} />
            ))}
          </article>
        ))}
      </div>
    </section>
  );
}
