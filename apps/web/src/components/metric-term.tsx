import type { ReactNode } from "react";
import definitions from "virtual:glossary";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ESTIMATES, inlineMarkdown, type Term } from "@/lib/glossary";

function Definition({ term }: { term: Term }) {
  return (
    <PopoverContent aria-label={term}>
      <p className="font-semibold">
        {term}
        {ESTIMATES.has(term) && (
          <>
            {" "}
            <span className="ml-1 font-normal text-muted-foreground">Estimate</span>
          </>
        )}
      </p>
      <p className="mt-1 leading-relaxed">
        {inlineMarkdown(definitions[term]).map((part, index) => {
          switch (part.kind) {
            case "link":
              return (
                <a key={index} href={part.href} target="_blank" rel="noreferrer" className="underline">
                  {part.text}
                </a>
              );
            case "emphasis":
              return <em key={index}>{part.text}</em>;
            case "code":
              return (
                <code key={index} className="font-mono text-[0.9em]">
                  {part.text}
                </code>
              );
            default:
              return part.text;
          }
        })}
      </p>
    </PopoverContent>
  );
}

export function MetricTerm({ term, children }: { term: Term; children?: ReactNode }) {
  return (
    <>
      <Popover>
        <PopoverTrigger className="cursor-help text-left [text-transform:inherit] underline decoration-muted-foreground/60 decoration-dotted underline-offset-4 hover:text-foreground">
          {children ?? term}
        </PopoverTrigger>
        <Definition term={term} />
      </Popover>
      {ESTIMATES.has(term) && (
        <>
          {" "}
          <abbr title="estimate" className="font-normal tracking-normal normal-case no-underline">
            est.
          </abbr>
        </>
      )}
    </>
  );
}

export function MetricInfo({ term }: { term: Term }) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Definition of ${term}`}
        className="mr-1 inline-flex size-4 cursor-help items-center justify-center rounded-md border border-current align-[-0.15em] text-[0.65rem] leading-none font-semibold text-muted-foreground hover:text-foreground"
      >
        i
      </PopoverTrigger>
      <Definition term={term} />
    </Popover>
  );
}
