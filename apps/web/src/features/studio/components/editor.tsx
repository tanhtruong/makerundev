import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { isDemo } from "@/lib/demo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import mark from "@/features/studio/assets/mark.webp";
import track from "@/features/studio/assets/track.webp";
import watch from "@/features/studio/assets/watch.webp";
import { Preview } from "@/features/studio/components/preview";
import type { Format } from "@/features/studio/utils/download";
import { stories, type Art, type Draft, type Story } from "@/features/studio/utils/story";
import type { StudioStory } from "@/lib/api/model/studio-story.gen";
import { distance } from "@/lib/format";

const field =
  "mt-1.5 block w-full min-w-0 rounded-md border border-input bg-background px-2.5 py-2 text-[15px] font-normal";
const primary = "h-10 border-primary bg-primary px-5 text-background hover:bg-primary/90 disabled:bg-muted";
interface Props {
  data: StudioStory;
  heading: ReactNode;
  setBusy: (flag: boolean) => void;
  manual: number | undefined;
  setManual: (n?: number) => void;
}
async function decode(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

function assets() {
  return Promise.all([decode(mark), decode(watch), decode(track)]);
}

export function Editor({ data, heading, setBusy, manual, setManual }: Props) {
  const { initial, options } = stories(data);
  const [choice, choose] = useState(manual ? "Two distances" : initial.title);
  const [changes, save] = useState<Record<string, Partial<Story>>>({});
  const template = options.find((s) => s.title === choice) ?? initial;
  const current = { ...template, ...changes[template.title] };
  const [photo, setPhoto] = useState<HTMLImageElement>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState<number>();
  const job = useRef<AbortController | null>(null);
  const latestPhoto = useRef<File | null>(null);
  const [format, setFormat] = useState<Format>("both");
  const artwork = useQuery({ queryKey: ["studio-art"], queryFn: assets, staleTime: Infinity });
  const video = useQuery({
    queryKey: ["studio-codec"],
    queryFn: async () => (await import("@/features/studio/utils/video")).videoCodec(),
    staleTime: Infinity,
    retry: false,
  });
  const codec = video.data ?? null;
  const actual = codec ? format : "carousel";
  const busy = progress !== undefined;
  const training = typeof template.slides[0].graphic === "object";
  const optionsArt: Art[] = ["GPS watch", "Runner", training ? "Training chart" : "Pace chart"];
  if (!training && data.reps) optionsArt.push("Timer");
  optionsArt.push("My photo");
  const draft: Draft | undefined = artwork.data
    ? {
        ...current,
        mark: artwork.data[0],
        run: data,
        photo:
          current.art === "GPS watch"
            ? artwork.data[1]
            : current.art === "Runner"
              ? artwork.data[2]
              : current.art === "My photo"
                ? photo
                : undefined,
      }
    : undefined;
  useEffect(
    () => () => {
      job.current?.abort();
    },
    [],
  );
  function edit(part: Partial<Story>) {
    setMessage("");
    save({ ...changes, [template.title]: { ...changes[template.title], ...part } });
  }
  async function upload(file: File) {
    latestPhoto.current = file;
    const url = URL.createObjectURL(file);
    setPhoto(undefined);
    setError("");
    try {
      const decoded = await decode(url);
      if (latestPhoto.current === file) setPhoto(decoded);
    } catch {
      if (latestPhoto.current === file) setError("Choose a readable JPEG, PNG or WebP photo.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function send(post: Draft) {
    if (job.current) return;
    const token = new AbortController();
    job.current = token;
    setProgress(0);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { download } = await import("@/features/studio/utils/download");
      await download(post, actual, codec, token.signal, setProgress);
      setMessage("ZIP ready. Check your downloads.");
    } catch {
      if (token.signal.aborted) setMessage("Export cancelled.");
      else setError("Could not export. Try the carousel alone or open Studio in a browser with video encoding.");
    } finally {
      setProgress(undefined);
      setBusy(false);
      job.current = null;
    }
  }
  return (
    <div className="grid min-w-0 items-start gap-6 md:grid-cols-[minmax(0,1.18fr)_minmax(18rem,1fr)] xl:gap-9">
      <div className="min-w-0 bg-muted px-4 pt-2 pb-5">
        {draft ? (
          <Preview draft={draft} key={template.title} />
        ) : artwork.isError ? (
          <Button onClick={() => void artwork.refetch()}>Reload artwork</Button>
        ) : (
          <p role="status">Loading preview…</p>
        )}
      </div>
      <div className="grid min-w-0 gap-4">
        {heading}
        <fieldset disabled={busy} className="grid min-w-0 gap-4 text-sm font-medium">
          <div className="grid grid-cols-2 gap-3">
            <label>
              Story
              <select
                className={field}
                value={template.title}
                onChange={(event) => {
                  choose(event.target.value);
                  setMessage("");
                  setError("");
                }}
              >
                {options.map((s) => (
                  <option key={s.title}>{s.title}</option>
                ))}
              </select>
            </label>
            <label>
              Cover art
              <select
                className={field}
                value={current.art}
                onChange={(event) => {
                  edit({ art: event.target.value as Art });
                  setError("");
                }}
              >
                {optionsArt
                  .filter((art) => !isDemo || art !== "My photo")
                  .map((a) => (
                    <option key={a}>{a}</option>
                  ))}
              </select>
            </label>
          </div>
          {template.scope && <p className="-mt-1 text-sm font-normal text-muted-foreground">{template.scope}</p>}
          {current.art === "My photo" && (
            <label>
              Choose a cover photo
              <input
                className={field}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void upload(file);
                }}
              />
            </label>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label>
              Cover headline
              <Input
                className="mt-1.5 font-normal"
                value={current.headline}
                maxLength={26}
                onChange={(event) => {
                  edit({ headline: event.target.value });
                }}
              />
            </label>
            <label>
              Second line
              <Input
                className="mt-1.5 font-normal"
                value={current.line}
                maxLength={26}
                onChange={(event) => {
                  edit({ line: event.target.value });
                }}
              />
            </label>
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="studio-caption">Caption</label>
              <button
                type="button"
                className="text-primary hover:underline"
                onClick={() => {
                  const box = document.getElementById("studio-caption");
                  if (box instanceof HTMLTextAreaElement) {
                    box.focus();
                    box.select();
                  }
                  if (window.isSecureContext && "clipboard" in navigator)
                    void navigator.clipboard.writeText(current.caption).then(
                      () => {
                        setMessage("Caption copied.");
                      },
                      () => {
                        setMessage("Copy the selected caption.");
                      },
                    );
                  else setMessage("Copy the selected caption.");
                }}
              >
                Copy
              </button>
            </div>
            <div className="mt-1.5 rounded-md border border-input bg-background py-2 focus-within:ring-2 focus-within:ring-primary">
              <textarea
                id="studio-caption"
                rows={template.caption.length < 150 ? 5 : 7}
                maxLength={2200}
                className="block w-full resize-y px-2.5 text-[15px] leading-6 font-normal outline-none"
                value={current.caption}
                onChange={(event) => {
                  edit({ caption: event.target.value });
                }}
              />
            </div>
          </div>
          <label className="flex min-h-10 cursor-pointer items-center gap-2.5">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={current.signature ?? false}
              onChange={(event) => {
                edit({ signature: event.target.checked });
              }}
            />
            Add makerun.dev to slides, cover and video
          </label>
          <div className="flex items-end gap-3">
            <label className="min-w-0 flex-1">
              Export
              <select
                className={field}
                value={actual}
                onChange={(e) => {
                  setFormat(e.target.value as Format);
                  setMessage("");
                }}
              >
                <option value="both" disabled={!codec}>
                  Carousel + Reel
                </option>
                <option value="carousel">Carousel only</option>
                <option value="reel" disabled={!codec}>
                  Reel only
                </option>
              </select>
            </label>
            <Button
              className={primary}
              disabled={!draft || video.isPending || !current.headline.trim() || (current.art === "My photo" && !photo)}
              onClick={() => {
                if (draft) void send(draft);
              }}
            >
              Export ZIP
            </Button>
          </div>
        </fieldset>
        {busy && (
          <div className="flex items-center gap-3">
            <progress className="min-w-0 flex-1" aria-label="Export progress" max="100" value={progress} />
            <Button
              onClick={() => {
                job.current?.abort();
              }}
            >
              Cancel
            </Button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="grid gap-2 text-sm text-muted-foreground">
          {message && (
            <p role="status" className="font-medium text-foreground">
              {message}
            </p>
          )}
          {!video.isPending && !codec && (
            <p>
              Video export needs a browser with WebCodecs on localhost or HTTPS. You can still preview the Reel and
              export slides.
            </p>
          )}
          <p>
            {actual !== "reel" && "4 PNG slides · "}
            {actual !== "carousel" && "16 s " + (codec === "avc" ? "MP4" : "WebM") + " + cover · "}Caption
            {actual !== "reel" && " and alt text"}
          </p>
          <p>
            Rendered on this device. Run names, dates, GPS and heart rate stay out of exports. Check any photo and edits
            before sharing.
          </p>
        </div>
        {data.connect_distance_m !== null ? (
          <div className="border-t border-border pt-3 text-sm">
            Garmin Connect · {distance(data.connect_distance_m)} km{" "}
            {manual ? (
              <Button
                disabled={busy}
                className="ml-1"
                onClick={() => {
                  setManual();
                }}
              >
                Clear entry
              </Button>
            ) : (
              <span className="text-muted-foreground">at sync</span>
            )}
          </div>
        ) : (
          <details className="border-t border-border pt-3 text-sm">
            <summary className="cursor-pointer font-medium text-primary">Compare a Garmin distance</summary>
            <p className="my-2 text-muted-foreground">
              No separate Connect total was saved. Enter the distance shown in Garmin for this run. This resets the
              draft and leaves the activity unchanged.
            </p>
            <form
              className="flex items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const n = Number(new FormData(event.currentTarget).get("km"));
                if (n > 0) setManual(Math.round(n * 1000));
              }}
            >
              <label>
                Connect distance (km)
                <Input name="km" type="number" step=".01" min=".01" max="10000" required />
              </label>
              <Button disabled={busy} type="submit">
                Compare
              </Button>
            </form>
          </details>
        )}
      </div>
    </div>
  );
}
