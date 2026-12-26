import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { inlineMarkdown, parseGlossary, TERMS } from "../apps/web/src/lib/glossary.ts";

const glossary = new URL("../glossary/", import.meta.url);
const metrics = [];
for (const file of readdirSync(glossary).filter((file) => file.endsWith(".md"))) {
  const text = readFileSync(new URL(file, glossary), "utf8");
  const aliases = new Map(
    Array.from(text.matchAll(/^\*\*([^*]+)\*\* \(([^)]+)\) - /gm), ([, name, alias]) => [name, alias]),
  );
  for (const [name, definition] of parseGlossary(text)) {
    if (file === "activities.md" && !TERMS.includes(name)) continue;
    const meaning = inlineMarkdown(definition)
      .map((part) => part.text)
      .join("");
    metrics.push({ name, meaning, alias: aliases.get(name) });
  }
}
metrics.sort((left, right) => left.name.localeCompare(right.name, "en"));
const content = `const guideTerms = [\n${metrics.map((metric) => "  " + JSON.stringify(metric)).join(",\n")}\n];\n`;
const target = new URL("../apps/landing/terms.js", import.meta.url);
if (process.argv.includes("--check")) {
  if (readFileSync(target, "utf8") !== content)
    throw new Error("Update the public metric guide with node scripts/guide-terms.mjs");
} else {
  writeFileSync(target, content);
}
