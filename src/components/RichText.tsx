import Link from "next/link";

/** Renders plain text with @mentions and BUG-xxxx references highlighted. Never renders HTML. */
export function RichText({ text, className = "" }: { text?: string | null; className?: string }) {
  if (!text) return <span className="muted italic">—</span>;
  const parts = text.split(/(@[a-z0-9._-]+|BUG-\d{4,})/gi);
  return (
    <div className={`prose-pre ${className}`}>
      {parts.map((p, i) =>
        /^@[a-z0-9._-]+$/i.test(p) ? <span key={i} className="rounded bg-blue-50 px-0.5 font-medium text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">{p}</span>
        : /^BUG-\d{4,}$/i.test(p) ? <Link key={i} href={`/issues/${p.toUpperCase()}`} className="link font-mono">{p}</Link>
        : <span key={i}>{p}</span>,
      )}
    </div>
  );
}
