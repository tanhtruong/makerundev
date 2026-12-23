import { strToU8, zipSync } from "fflate";

import { render } from "@/features/studio/utils/render";
import { descriptions, type Draft } from "@/features/studio/utils/story";
import type { Codec } from "@/features/studio/utils/video";

export type Format = "both" | "carousel" | "reel";

async function png(canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((data) => {
      if (data) resolve(data);
      else reject(new Error("Missing image."));
    });
  });
  return new Uint8Array(await blob.arrayBuffer());
}

export async function download(
  draft: Draft,
  format: Format,
  codec: Codec | null,
  signal: AbortSignal,
  progress: (value: number) => void,
) {
  const canvas = document.createElement("canvas");
  const files: Record<string, Uint8Array> = { "caption.txt": strToU8(draft.caption.trim() + "\n") };
  if (format !== "reel") {
    files["alt-text.txt"] = strToU8(descriptions(draft) + "\n");
    for (let i = 0; i < 4; i++) {
      signal.throwIfAborted();
      render(canvas, draft, "Carousel", i);
      files["0" + String(i + 1) + ".png"] = await png(canvas);
    }
  }
  if (format !== "carousel") {
    if (!codec) throw new Error("No video codec.");
    render(canvas, draft, "Cover");
    files["cover.png"] = await png(canvas);
    const { movie } = await import("@/features/studio/utils/video");
    files[codec === "avc" ? "reel.mp4" : "reel.webm"] = await movie(canvas, draft, codec, signal, progress);
  }
  signal.throwIfAborted();
  const zip = new Uint8Array(zipSync(files, { level: 0 }));
  const url = URL.createObjectURL(new Blob([zip], { type: "application/zip" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "makerundev-" + draft.title.toLowerCase().replaceAll(" ", "-") + ".zip";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60000);
}
