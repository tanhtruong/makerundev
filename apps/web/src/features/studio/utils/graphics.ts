import type { HistoryGraphic } from "@/features/studio/utils/history";
import type { StudioStory } from "@/lib/api/model/studio-story.gen";
import { distance, duration, metres } from "@/lib/format";

export const ink = "#201b47",
  night = "#17142f",
  iris = "#503bbd",
  lilac = "#c2b6ff",
  white = "#fff",
  orange = "#ff793c",
  gray = "#56546f";
const tau = 2 * Math.PI;
export const clamp = (n: number) => Math.max(0, Math.min(1, n));
export const ease = (n: number) => 1 - Math.pow(1 - clamp(n), 4);

export function graphics(c: CanvasRenderingContext2D, width: number, dark: boolean) {
  const text = dark ? white : ink,
    tint = dark ? lilac : iris,
    rule = dark ? "#514c72" : "#e0dbf5",
    accent = dark ? orange : "#b83f0e";
  const right = 80 + width;
  function label(
    s: string,
    x: number,
    y: number,
    size: number,
    color = text,
    weight = 620,
    max = width,
    align: CanvasTextAlign = "left",
  ) {
    c.fillStyle = color;
    c.textAlign = align;
    const font = (px: number) => {
      c.font = `${weight} ${px}px system-ui, -apple-system, sans-serif`;
      c.letterSpacing = `${-px * (weight > 700 ? 0.029 : 0.014)}px`;
    };
    font(size);
    const ratio = max / Math.max(1, c.measureText(s).width);
    if (ratio < 1) font(size * ratio);
    c.fillText(s, x, y, max);
  }
  function rect(x: number, y: number, w: number, h: number, color: string | CanvasGradient) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function line(x: number, y: number, X: number, Y: number, color: string, weight = 2) {
    c.strokeStyle = color;
    c.lineWidth = weight;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.stroke();
  }
  function dot(x: number, y: number, r: number, color: string) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fill();
  }
  function underline(x: number, y: number, w: number, q: number) {
    c.save();
    c.beginPath();
    c.rect(x - 12, y - 25, (w + 28) * q, 58);
    c.clip();
    c.strokeStyle = orange;
    c.lineWidth = 8;
    c.beginPath();
    c.moveTo(x, y + 3);
    c.quadraticCurveTo(x + w * 0.6, y - 19, x + w, y - 8);
    c.quadraticCurveTo(x + w * 0.5, y - 7, x + 23, y + 10);
    c.stroke();
    c.restore();
  }
  function lanes() {
    c.save();
    c.translate(745, 1420);
    c.rotate(-0.53);
    for (let i = 0; i < 7; i++) {
      const r = 445 + i * 51;
      c.strokeStyle = "#312b56";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(-2100, -r);
      c.lineTo(0, -r);
      c.arc(0, 0, r, -tau / 4, tau / 4);
      c.lineTo(-2100, r);
      c.stroke();
    }
    c.restore();
  }
  function timer(seconds: number, q: number) {
    const x = 80 + width / 2,
      y = 865;
    for (let i = 0; i < 60; i++) {
      const a = (tau * i) / 60;
      const radius = i % 5 ? 206 : 192;
      line(
        x + radius * Math.cos(a),
        y + radius * Math.sin(a),
        x + 217 * Math.cos(a),
        y + 217 * Math.sin(a),
        lilac,
        i % 5 ? 3 : 6,
      );
    }
    const start = -tau / 4,
      end = start + q * tau;
    for (const [color, a] of [
      ["#453a72", start + tau],
      [orange, end],
    ] as const) {
      c.strokeStyle = color;
      c.lineWidth = 19;
      c.beginPath();
      c.arc(x, y, 245, start, a);
      c.stroke();
    }
    dot(x + 245 * Math.cos(end), y + 245 * Math.sin(end), 17, white);
    label(seconds < 120 ? String(seconds) + "s" : duration(seconds), x, y + 27, 123, white, 760, 354, "center");
    label("per rep", x, y + 97, 45, lilac, 650, 335, "center");
  }
  function pair(a: string, b: string, A: number, B: number, fmt: (v: number) => string, q: number) {
    const max = Math.max(A, B, 1);
    for (const [i, n] of [A, B].entries()) {
      const y = 801 + i * 183;
      label(i ? b : a, 80, y, 44, text, 570, width * 0.62);
      label(fmt(n), right, y, 49, text, 740, width * 0.35, "right");
      rect(80, y + 30, width, 50, rule);
      rect(80, y + 30, (width * n * ease(q)) / max, 50, i ? accent : tint);
    }
  }
  function history(graphic: HistoryGraphic, q: number) {
    if ("pair" in graphic) {
      pair(...graphic.pair, q);
      return;
    }
    const { series, step, format } = graphic;
    const max = Math.max(...series);
    const dx = width / series.length;
    label("Peak " + step, 80, 726, 40, text, 580, width * 0.4);
    label(format(max), right, 726, 43, text, 720, width * 0.57, "right");
    line(80, 794, right, 794, rule);
    line(80, 1050, right, 1050, rule);
    series.forEach((value, i) => {
      const h = max ? (value / max) * 256 * ease(q * 2 - i / series.length) : 0;
      const peak = max > 0 && value === max;
      rect(80 + (i + 0.1) * dx, 1050 - h, 0.8 * dx, h, peak ? accent : tint);
      if (peak && h > 0) dot(80 + (i + 0.5) * dx, 1026 - h, 8, accent);
    });
    label("First " + step, 80, 1115, 37, text, 560, width * 0.45);
    label("Last " + step, right, 1115, 37, text, 560, width * 0.45, "right");
  }
  function clocks(r: StudioStory, q: number) {
    pair("Moving", "Elapsed", r.moving_s, r.elapsed_s, duration, q);
  }
  function plot(r: StudioStory, pace: boolean, q: number) {
    const samples = r.series;
    let min = Infinity,
      max = 0;
    for (const p of samples) {
      const v = pace ? p.pace_s_per_km : p.distance_m;
      if (v !== null) {
        min = Math.min(min, v);
        max = Math.max(max, v);
      }
    }
    if (samples.length < 2 || !isFinite(min) || !r.elapsed_s) {
      clocks(r, q);
      return;
    }
    const span = Math.max(pace ? 60 : 1, max - min),
      mid = (min + max) / 2;
    label(
      pace ? "Pace · " + String(r.pace_window_s) + " s average" : "Distance over time",
      80,
      727,
      39,
      text,
      570,
      width * 0.75,
    );
    label(pace ? "Faster ↑" : distance(r.distance_m) + " km", right, 727, 32, text, 560, width * 0.24, "right");
    for (let i = 0; i < 4; i++) line(80, 770 + i * 91, right, 770 + i * 91, rule);
    let previous: { x: number; y: number } | undefined;
    for (const p of samples) {
      if (p.elapsed_s > r.elapsed_s * q) break;
      const v = pace ? p.pace_s_per_km : p.distance_m;
      if (v === null) {
        previous = undefined;
        continue;
      }
      const x = 80 + (width * p.elapsed_s) / r.elapsed_s,
        y = 906 + ((pace ? 1 : -1) * 272 * (v - mid)) / span;
      if (previous) line(previous.x, previous.y, x, y, tint, 6);
      previous = { x, y };
    }
    if (previous) dot(previous.x, previous.y, 10, orange);
    label("0:00", 80, 1103, 34);
    label(duration(r.elapsed_s) + " elapsed", right, 1103, 34, text, 580, width * 0.7, "right");
  }
  function splits(r: StudioStory, q: number) {
    const times = r.split_times_s,
      dx = width / times.length;
    const fastest = times[(r.fastest_split ?? 1) - 1] ?? 0;
    times.forEach((v, i) => {
      const h = v > 0 ? (fastest / v) * 305 * ease(q * 2 - i / times.length) : 0;
      const active = i + 1 === r.fastest_split;
      rect(80 + dx * (i + 0.07), 1050 - h, dx * 0.86, h, active ? accent : tint);
      if (active) dot(80 + dx * (i + 0.5), 1026 - h, 10, accent);
    });
    label("Full splits by speed", 80, 1115, 38, text, 570, width * 0.7);
    label("Km " + String(r.fastest_split), right, 1115, 40, accent, 680, 200, "right");
  }
  function reps(ds: number[], q: number) {
    const min = ds.reduce((a, b) => Math.min(a, b)),
      max = ds.reduce((a, b) => Math.max(a, b));
    const span = Math.max(2, max - min),
      middle = (max + min) / 2;
    const pos = (n: number) => 890 - (265 * (n - middle)) / span;
    const dx = (width - 180) / Math.max(1, ds.length - 1);
    const high = q * (ds.length - 1);
    const x = 245;
    for (const v of metres(min) === metres(max) ? [middle] : [min, max]) {
      label(metres(v) + " m", 220, pos(v) + 12, 34, text, 590, 140, "right");
      line(x, pos(v), right, pos(v), rule);
    }
    const index = Math.min(ds.length - 1, Math.floor(high));
    const height = (i: number) => pos(ds[i] ?? middle);
    const radius = Math.min(13, dx * 0.25);
    for (let i = 0; i <= index; i++) {
      const y = height(i),
        left = x + i * dx;
      if (i > 0) line(left - dx, height(i - 1), left, y, tint, 7);
      dot(left, y, radius, tint);
    }
    const start = height(index),
      end = height(Math.min(index + 1, ds.length - 1));
    const px = x + high * dx,
      py = start + (end - start) * (high - index);
    line(x + index * dx, start, px, py, tint, 7);
    dot(px, py, 27, "#ff793c40");
    dot(px, py, 15, orange);
    label("Rep 1", x, 1115, 36, text, 560, 150, "center");
    label("Rep " + String(ds.length), right, 1115, 36, text, 560, 200, "right");
  }
  return {
    label,
    rect,
    line,
    underline,
    lanes,
    timer,
    history,
    clocks,
    pair,
    plot,
    splits,
    reps,
    right,
    text,
    tint,
    accent,
  };
}
