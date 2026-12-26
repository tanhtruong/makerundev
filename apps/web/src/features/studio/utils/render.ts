import type { Draft, View } from "@/features/studio/utils/story";
import { clamp, ease, graphics, gray, iris, night, orange, white } from "@/features/studio/utils/graphics";
import { distance, duration, metres } from "@/lib/format";

export const seconds = 16;
export const fps = 30;
export function render(canvas: HTMLCanvasElement, draft: Draft, view: View, value = 0) {
  const vertical = view !== "Carousel",
    h = vertical ? 1920 : 1350,
    w = vertical ? 846 : 920;
  if (canvas.width !== 1080) canvas.width = 1080;
  if (canvas.height !== h) canvas.height = h;
  const c = canvas.getContext("2d", { alpha: false });
  if (!c) throw new Error("Unable to draw this post.");
  c.setTransform(1, 0, 0, 1, 0, vertical ? 203 : 0);
  c.lineJoin = c.lineCap = "round";
  c.imageSmoothingQuality = "high";
  const { run, slides, mark, photo } = draft;
  const ds = run.reps?.distances_m;
  const replay = view === "Reel" && draft.title === "Intervals" ? run.reps : null;
  function signature(ctx: CanvasRenderingContext2D, g: ReturnType<typeof graphics>) {
    if (!draft.signature) return;
    ctx.drawImage(mark, 80, 73, 55, 55);
    g.label("makerun.dev", 148, 115, 40, g.text, 660);
  }
  function scene(ctx: CanvasRenderingContext2D, n: number, q: number) {
    const dark = n % 2 === 0;
    const g = graphics(ctx, w, dark);
    const { label, text, right, rect, line } = g;
    rect(0, -400, 1080, 2500, dark ? night : white);
    if (dark) g.lanes();
    const slide = slides[n - 1];
    let footer = draft.intro;
    if (!slide) {
      if (photo) {
        const scale = Math.max(1080 / photo.naturalWidth, 1350 / photo.naturalHeight);
        const width = photo.naturalWidth * scale,
          height = photo.naturalHeight * scale;
        rect(0, -400, 1080, 2500, night);
        ctx.drawImage(photo, (1080 - width) / 2, (1350 - height) / 2, width, height);
        const shade = ctx.createLinearGradient(0, 0, 0, 1350);
        shade.addColorStop(0, vertical ? night : "#100b2655");
        shade.addColorStop(0.36, draft.art === "My photo" ? "#100b26ce" : "#100b2610");
        shade.addColorStop(0.6, "#100b2600");
        shade.addColorStop(1, vertical ? night : "#0e0921f0");
        rect(0, -1, 1080, 1352, shade);
      } else if (draft.art === "Timer" && run.reps) g.timer(run.reps.duration_s, q);
      else if (draft.art === "Training chart" && typeof slides[0].graphic === "object") g.history(slides[0].graphic, q);
      else g.plot(run, true, q);
      label(draft.headline, 73, 314, 137, white, 770);
      label(draft.line, 73, 457 + 18 * (1 - ease(q)), 137, white, 770);
      g.underline(83, 506, 376, ease(q * 2));
    } else {
      footer = slide.footer;
      label(slide.label, 78, 298, 70, dark ? g.tint : gray, 630);
      label(slide.value, 67, 520 + 23 * (1 - ease(q)), 230, dark ? white : iris, 775);
      label(slide.description, 80, 612, 48, text, 550);
      if (typeof slide.graphic === "object") g.history(slide.graphic, q);
      else
        switch (slide.graphic) {
          case "pace":
          case "distance":
            g.plot(run, slide.graphic === "pace", q);
            break;
          case "splits":
            g.splits(run, q);
            break;
          case "clocks":
            g.clocks(run, q);
            break;
          case "reps":
            if (ds) g.reps(ds, q);
            break;
          case "ends":
            if (ds)
              g.pair(
                "Rep 1",
                "Rep " + String(ds.length),
                ds[0] ?? 0,
                ds[ds.length - 1] ?? 0,
                (v) => metres(v) + " m",
                q,
              );
            break;
          case "totals":
            g.pair(
              "Garmin Connect",
              "Recording",
              run.connect_distance_m ?? 0,
              run.distance_m,
              (v) => distance(v) + " km",
              q,
            );
            break;
          case "kilometre":
            g.pair(
              "Split · moving",
              "Best · elapsed",
              run.split_times_s[(run.fastest_split ?? 1) - 1] ?? 0,
              run.best_km_s ?? 0,
              duration,
              q,
            );
            break;
        }
    }
    signature(ctx, g);
    if (!vertical) label("0" + String(n + 1) + " / 04", right, 115, 31, text, 580, 180, "right");
    const bottom = vertical ? 1240 : 1260;
    if (n) line(80, bottom - 82, right, bottom - 82, dark ? "#ffffff66" : "#ccc9df");
    const arrow = !vertical && n !== 3;
    label(footer, 80, bottom, 45, text, 620, w - (arrow ? 110 : 0));
    if (arrow) {
      const y = bottom - 16;
      line(right - 80, y, right, y, g.accent, 7);
      for (const dy of [-22, 22]) line(right - 24, y + dy, right, y, g.accent, 7);
    }
  }
  if (view !== "Reel") {
    scene(c, vertical ? 0 : value, 1);
    return;
  }
  const t = Math.min(seconds - 0.001, value);
  const index = Math.min(3, Math.floor(t / 4)),
    sec = t % 4;
  const q = clamp(sec / 2.5);
  const k = q * q * (3 - 2 * q);
  if (replay && ds && t >= 4 && t < 12) {
    const progress = clamp((t - 4.65) / 6.35);
    const frame = progress * (ds.length - 1);
    const rep = Math.ceil(frame);
    const g = graphics(c, w, false);
    g.rect(0, -400, 1080, 2500, white);
    signature(c, g);
    g.label(`Rep ${rep + 1} / ${ds.length}`, 80, 297, 74);
    g.label(metres(ds[rep] ?? null) + " m", 66, 526, 231, iris, 770);
    g.label(duration(replay.duration_s) + " per work interval", 80, 621, 48);
    g.reps(ds, (Math.floor(frame) + ease(frame % 1)) / (ds.length - 1));
    g.label("Distance from each work lap", 80, 1240, 44);
  } else scene(c, index, index === 0 ? 0.12 + 0.88 * k : k);
  if (sec > 3.56 && !(replay && index === 1)) {
    const a = clamp((sec - 3.56) / 0.44);
    const y = 1840 - a * a * (3 - 2 * a) * 2300;
    c.save();
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(1080, y - 140);
    c.lineTo(1080, 2000);
    c.lineTo(0, 2000);
    c.closePath();
    c.clip();
    if (replay && index === 0) render(canvas, draft, "Reel", 4);
    else scene(c, (index + 1) % 4, index === 3 ? 0.12 : 0);
    c.restore();
    graphics(c, w, false).line(0, y, 1080, y - 140, orange, 27);
  }
}
