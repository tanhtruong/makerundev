import {
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  WebMOutputFormat,
  Output,
  Quality,
  canEncodeVideo,
} from "mediabunny";

import { fps, render, seconds } from "@/features/studio/utils/render";
import type { Draft } from "@/features/studio/utils/story";

export type Codec = "avc" | "vp9";
const settings = { width: 1080, height: 1920, quality: new Quality("high"), frameRate: fps };

export async function videoCodec() {
  for (const codec of ["avc", "vp9"] as const) {
    if (await canEncodeVideo(codec, settings)) return codec;
  }
  return null;
}

export async function movie(
  canvas: HTMLCanvasElement,
  draft: Draft,
  codec: Codec,
  signal: AbortSignal,
  progress: (value: number) => void,
) {
  const target = new BufferTarget();
  const output = new Output({
    format: codec === "avc" ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat(),
    target,
  });
  const source = new CanvasSource(canvas, { codec, quality: new Quality("high") });
  output.addVideoTrack(source, { frameRate: fps });
  try {
    await output.start();
    const frames = fps * seconds;
    for (let i = 0; i < frames; i++) {
      signal.throwIfAborted();
      render(canvas, draft, "Reel", i / fps);
      await source.add(i / fps, 1 / fps);
      if (i % 6 === 0) progress(Math.floor((i * 100) / frames));
    }
    await output.finalize();
    if (!target.buffer) throw new Error("Missing video.");
    return new Uint8Array(target.buffer);
  } finally {
    if (output.state === "started") await output.cancel();
  }
}
