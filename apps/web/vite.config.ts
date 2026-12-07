import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

import { definitions } from "./src/lib/glossary";
import { SERVER_PATHS } from "./src/lib/server-pages";

const SERVER = "http://127.0.0.1:8000";
const FONTS = ["barlow", "barlow-semi-condensed", "barlow-condensed"];
const CHUNK_BUDGET_KB = 500;
const MAPLIBRE_CHUNK = "maplibre-gl";
const MAPLIBRE_CHUNK_BUDGET_KB = 1100;
const MAP_LICENSES = {
  "noto-sans.txt": "public/assets/map/fonts/OFL.txt",
  "protomaps-sprites.txt": "public/assets/map/sprites/LICENSE.md",
};

function assetLicenses(): Plugin {
  return {
    name: "asset-licenses",
    apply: "build",
    generateBundle() {
      const sources: [string, string][] = [
        ...FONTS.map((font): [string, string] => [`${font}.txt`, `node_modules/@fontsource/${font}/LICENSE`]),
        ...Object.entries(MAP_LICENSES),
      ];
      for (const [name, source] of sources) {
        this.emitFile({
          type: "asset",
          fileName: `licenses/${name}`,
          source: readFileSync(path.resolve(import.meta.dirname, source)),
        });
      }
    },
  };
}

function chunkBudgets(): Plugin {
  return {
    name: "chunk-budgets",
    apply: "build",
    generateBundle(_options, bundle) {
      const over = Object.values(bundle).flatMap((output) => {
        if (output.type !== "chunk") return [];
        const kilobytes = Buffer.byteLength(output.code) / 1000;
        const budget = output.name === MAPLIBRE_CHUNK ? MAPLIBRE_CHUNK_BUDGET_KB : CHUNK_BUDGET_KB;
        return kilobytes > budget
          ? [`${output.fileName} is ${kilobytes.toFixed(2)} kB, over its ${String(budget)} kB budget`]
          : [];
      });
      if (over.length > 0) this.error(over.join("; "));
    },
  };
}

function glossary(): Plugin {
  const id = "virtual:glossary";
  const folder = path.resolve(import.meta.dirname, "../../glossary");
  return {
    name: "glossary",
    resolveId: (requested) => (requested === id ? `\0${id}` : undefined),
    load(resolved) {
      if (resolved !== `\0${id}`) return undefined;
      const sources = readdirSync(folder)
        .filter((name) => name.endsWith(".md"))
        .map((name) => path.join(folder, name));
      for (const source of sources) this.addWatchFile(source);
      const markdown = sources.map((source) => readFileSync(source, "utf8")).join("\n");
      return `export default ${JSON.stringify(definitions(markdown))};`;
    },
  };
}

export default defineConfig({
  plugins: [
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
      routesDirectory: "src/app/routes",
      generatedRouteTree: "src/app/route-tree.gen.ts",
      routeFileIgnorePattern: "\\.test\\.",
    }),
    react(),
    tailwindcss(),
    assetLicenses(),
    chunkBudgets(),
    glossary(),
  ],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  build: {
    outDir: "../server/src/makerundev_server/web",
    emptyOutDir: true,
    license: { fileName: "third-party-licenses.md" },
    chunkSizeWarningLimit: Math.max(CHUNK_BUDGET_KB, MAPLIBRE_CHUNK_BUDGET_KB),
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [{ name: MAPLIBRE_CHUNK, test: /node_modules[\\/].*maplibre-gl/ }] },
      },
    },
  },
  server: {
    proxy: Object.fromEntries(SERVER_PATHS.map((prefix) => [prefix, SERVER])),
  },
  test: {
    environment: "jsdom",
    env: { TZ: "Europe/Copenhagen" },
    setupFiles: ["src/testing/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
