import { describe, expect, it } from "vitest";

import { inlineMarkdown, parseGlossary } from "@/lib/glossary";

const MARKDOWN = `# Glossary

**Pace** (moving pace) - Moving time per kilometre.

**Grade-adjusted pace** (GAP) - The flat-ground pace with the same energy cost,
by the model of Minetti et al. (2002).

Their paper gives the cost:

\`\`\`text
**Not an entry** - a line inside a code block
\`\`\`

**D′** (D prime) - The distance past critical speed:
\`\`\`text
D′ = intercept
\`\`\`

| \`metres\` | **Climb** - not an entry |
`;

describe("a glossary entry's definition is its first paragraph", () => {
  it("reads past an alias, joins wrapped lines and stops at a blank line or a code block", () => {
    expect(Object.fromEntries(parseGlossary(MARKDOWN))).toEqual({
      Pace: "Moving time per kilometre.",
      "Grade-adjusted pace": "The flat-ground pace with the same energy cost, by the model of Minetti et al. (2002).",
      "D′": "The distance past critical speed:",
    });
  });

  it("splits links, emphasis and code from plain text", () => {
    expect(inlineMarkdown("Uses *The Secret of Running*, see [Stryd](https://stryd.com/a_b) for `v` in m/s.")).toEqual([
      { kind: "text", text: "Uses " },
      { kind: "emphasis", text: "The Secret of Running" },
      { kind: "text", text: ", see " },
      { kind: "link", text: "Stryd", href: "https://stryd.com/a_b" },
      { kind: "text", text: " for " },
      { kind: "code", text: "v" },
      { kind: "text", text: " in m/s." },
    ]);
  });
});
