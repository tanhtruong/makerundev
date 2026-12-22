import type { ReactNode } from "react";

export function SectionHeading({ children }: { children: ReactNode }) {
  return <h2 className="section-title">{children}</h2>;
}

export function InlineCode({ children }: { children: ReactNode }) {
  return <code className="bg-muted px-1 text-foreground">{children}</code>;
}
