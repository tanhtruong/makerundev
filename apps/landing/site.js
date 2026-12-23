const find = (selector) => document.querySelector(selector);
const plot = find("#plot");
const series = find("#series");
const terrain = find(".terrain");
const metric = find("#metric");
const axis = find("#axis");
const points = workout.points;
const last = points.length - 1;
const motion = matchMedia("(prefers-reduced-motion: no-preference)");
const arrival = "cubic-bezier(.22, .82, .26, 1)";
let selected = 0;
let coordinates = [];

function playRoute() {
  if (!motion.matches) return;
  for (const animation of terrain.getAnimations({subtree: true})) animation.cancel();
  const duration = 3800;
  const travel = {duration, easing: "cubic-bezier(.28, .12, .62, .96)"};
  terrain.querySelector("svg").animate({scale: [1, 1.02, 1]}, {duration, easing: "ease-in-out"});
  for (const segment of terrain.querySelectorAll("use")) {
    const tail = segment.classList.contains("trail") ? 86 : 0;
    segment.animate({
      strokeDashoffset: [tail, tail - 1000],
      opacity: [0, 1, 1, 0],
      offset: [0, .045, .995, 1],
    }, travel);
  }
  for (const ring of terrain.querySelectorAll("circle")) {
    ring.animate({scale: [1, 3.5], opacity: [0, .9, 0], offset: [0, .08, 1]}, {
      duration: 920, delay: ring.classList.contains("start") ? 0 : duration - 210, easing: "ease-out",
    });
  }
}

function clock(seconds) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

function inspect(index) {
  selected = Math.max(0, Math.min(last, index));
  const [metres, seconds, pace, bpm] = points[selected];
  const [x, y] = coordinates[selected];
  const where = axis.value === "time" ? clock(seconds) : (metres / 1000).toFixed(2) + " km";
  const value = metric.value === "pace" ? clock(pace) + " /km" : bpm + " bpm";
  plot.setAttribute("aria-valuenow", selected);
  plot.setAttribute("aria-valuetext", where + ", " + value);
  plot.style.setProperty("--x", x + "%");
  plot.style.setProperty("--y", y + "%");
  find("#reading").textContent = where + " · " + value;
}

function tick(kind, percent, label) {
  const mark = document.createElement("span");
  mark.className = kind;
  mark.style.setProperty("--at", percent + "%");
  mark.textContent = label;
  find("#ticks").append(mark);
}

function draw() {
  const pace = metric.value === "pace";
  const time = axis.value === "time";
  const dimension = time ? 1 : 0;
  const extent = points[last][dimension];
  const height = (value) => pace ? (value - 180) / 252 : (180 - value) / 60;
  find("#unit").textContent = pace ? "30 s average · min/km" : "bpm";
  find("#ticks").replaceChildren();
  for (const value of pace ? [240, 300, 360] : [170, 150, 130]) {
    tick("horizontal", height(value) * 100, pace ? clock(value) : value);
  }
  const step = time ? 600 : 1000;
  for (let value = 0; value < extent; value += step) {
    tick("vertical", 100 * value / extent, time ? clock(value) : value / 1000);
  }
  coordinates = points.map((point) => [100 * point[dimension] / extent, 100 * height(point[pace ? 2 : 3])]);
  const line = coordinates.map(([x, y], i) => (i ? "L" : "M") + (x * 10).toFixed(1) + " " + (y * 2).toFixed(1)).join("");
  find("#trace").setAttribute("d", line);
  find("#area").setAttribute("d", line + "V200H0Z");
  inspect(selected);
}

function sweep(duration) {
  if (!motion.matches || plot.classList.contains("inspecting")) return;
  finishSweep();
  series.animate({clipPath: ["inset(-4px 100% -4px -4px)", "inset(-4px)"]}, {
    duration, easing: "cubic-bezier(.25, .6, .35, 1)",
  });
}

function finishSweep() {
  for (const animation of series.getAnimations()) animation.cancel();
}

function redraw() {
  draw();
  sweep(460);
}

function follow(event) {
  const bounds = plot.getBoundingClientRect();
  const x = 100 * (event.clientX - bounds.left) / bounds.width;
  const index = coordinates.findIndex(([value]) => value >= x);
  const nearest = index > 0 && x - coordinates[index - 1][0] < coordinates[index][0] - x ? index - 1 : index;
  inspect(nearest === -1 ? last : nearest);
  plot.classList.add("inspecting");
}

plot.setAttribute("aria-valuemax", last);
plot.addEventListener("pointerdown", (event) => {
  plot.setPointerCapture(event.pointerId);
  follow(event);
});
plot.addEventListener("pointermove", follow);
plot.addEventListener("pointerleave", (event) => {
  if (event.pointerType === "mouse") plot.classList.remove("inspecting");
});
plot.addEventListener("blur", () => plot.classList.remove("inspecting"));
plot.addEventListener("keydown", (event) => {
  const steps = {
    ArrowLeft: selected - 1, ArrowRight: selected + 1,
    ArrowDown: selected - 1, ArrowUp: selected + 1,
    PageUp: selected + 20, PageDown: selected - 20, Home: 0, End: last,
  };
  if (event.key === "Escape") {
    plot.classList.remove("inspecting");
    return;
  }
  if (!Object.hasOwn(steps, event.key)) return;
  event.preventDefault();
  inspect(steps[event.key]);
  plot.classList.add("inspecting");
});
plot.addEventListener("focus", () => plot.classList.add("inspecting"));
plot.addEventListener("pointerenter", finishSweep);
plot.addEventListener("focus", finishSweep);
metric.addEventListener("change", redraw);
axis.addEventListener("change", redraw);

const expand = find("#expand");

function drawBars(start = 0) {
  const bars = Array.from(document.querySelectorAll("#results .time i"));
  bars.slice(start).forEach((bar, i) => {
    bar.animate({scale: ["0 1", "1 1"]}, {duration: 620, delay: i * 36, fill: "backwards", easing: arrival});
  });
}

function breakdown(view, expanded = false) {
  const effort = view === "efforts";
  const lap = view === "laps";
  const headings = effort
    ? ["Distance", "Time", "Pace (min/km)"]
    : [lap ? "Lap" : "Split", "Distance (km)", lap ? "Time" : "Moving time", "Pace (min/km)", "Avg HR (bpm)"];
  const rows = workout[view];
  const fastest = Math.min(...rows.map((row) => row[2]));
  const table = find("#results");
  const previous = table.tBodies[0].rows.length;
  table.setAttribute("aria-label", {laps: "Laps", splits: "Splits", efforts: "Best efforts"}[view]);
  table.tHead.innerHTML = "<tr>" + headings.map((name) => `<th scope="col">${name}</th>`).join("") + "</tr>";
  const visible = expanded ? rows : rows.slice(0, 6);
  table.tBodies[0].innerHTML = visible.map(([distance, seconds, pace, heart], i) => {
    const start = effort ? distance : i + 1;
    return `<tr><th scope="row">${start}</th>
      ${effort ? "" : `<td>${distance}</td>`}
      <td>${clock(seconds)}</td>
      <td><span class="time">${clock(pace)}<i style="--width:${100 * fastest / pace}%"></i></span></td>
      ${effort ? "" : `<td>${heart}</td>`}</tr>`;
  }).join("");
  if (motion.matches && previous && visible.length >= previous) {
    drawBars(expanded ? previous : 0);
  }
  expand.style.visibility = rows.length <= 6 ? "hidden" : "visible";
  expand.setAttribute("aria-expanded", expanded);
  find("#expand span").textContent = expanded ? "Show fewer" : `Show all ${rows.length} ${view}`;
  expand.onclick = () => breakdown(view, !expanded);
}

function choices(selector, change) {
  const buttons = document.querySelectorAll(selector + " .choices button");
  const indicator = document.createElement("span");
  indicator.className = "indicator";
  buttons[0].append(indicator);
  for (const button of buttons) {
    button.addEventListener("click", () => {
      if (button.contains(indicator)) return;
      const before = indicator.getBoundingClientRect();
      for (const animation of indicator.getAnimations()) animation.cancel();
      button.append(indicator);
      for (const other of buttons) other.setAttribute("aria-pressed", other === button);
      change(button.value);
      if (motion.matches) {
        const after = indicator.getBoundingClientRect();
        const from = `translateX(${before.left - after.left}px) scaleX(${before.width / after.width})`;
        indicator.animate({transform: [from, "none"]}, {duration: 420, easing: arrival});
      }
    });
  }
}

draw();
breakdown("splits");
choices(".breakdown", breakdown);
find(".analysis").hidden = false;

find("#replay").hidden = false;
for (const control of document.querySelectorAll('#replay, a[href="#top"]')) {
  control.addEventListener("click", playRoute);
}
window.addEventListener("load", () => {
  if (find("header").getBoundingClientRect().bottom > 0) playRoute();
}, {once: true});

let command = find("#uv-command");
const copyLabel = find("#copy span");
find(".setup .choices").hidden = false;
find("#copy").hidden = false;
let resetCopy;
choices(".setup", (method) => {
  const docker = method === "docker";
  find("#tool").href = docker ? "https://docs.docker.com/get-started/get-docker/" : "https://docs.astral.sh/uv/getting-started/installation/";
  find("#tool").textContent = docker ? "Docker" : "uv";
  copyLabel.textContent = "Copy";
  command.inert = true;
  command = find("#" + method + "-command");
  command.inert = false;
  if (motion.matches) command.animate({opacity: [.65, 1]}, 300);
});

find("#copy").addEventListener("click", async () => {
  const text = command.textContent;
  clearTimeout(resetCopy);
  try {
    await navigator.clipboard.writeText(text);
    if (command.textContent === text) copyLabel.textContent = "Copied";
  } catch {
    const range = document.createRange();
    range.selectNodeContents(command);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    copyLabel.textContent = "Copy manually";
  }
  resetCopy = setTimeout(() => { copyLabel.textContent = "Copy"; }, 2600);
});

function onArrival(element, enter) {
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    if (motion.matches) enter();
  });
  observer.observe(element);
}

onArrival(plot, () => sweep(1480));
onArrival(find("#results"), () => {
  if (find(".breakdown").contains(document.activeElement)) return;
  drawBars();
  for (const [i, row] of document.querySelectorAll("#results tbody tr").entries()) {
    row.animate({opacity: [.7, 1], translate: ["0 8px", "0 0"]}, {
      duration: 680, delay: i * 45, fill: "backwards", easing: arrival,
    });
  }
});

for (const intro of document.querySelectorAll(".columns > div:first-child")) {
  onArrival(intro, () => {
    intro.animate({translate: ["0 26px", "0 0"], opacity: [.65, 1]}, {duration: 1000, easing: arrival});
  });
}

const uv = find("#uv-command");
onArrival(uv, () => {
  if (uv.inert || find(".command").contains(document.activeElement)) return;
  if (uv.clientHeight > Math.ceil(parseFloat(getComputedStyle(uv).lineHeight))) return;
  uv.classList.add("typing");
});
for (const event of ["pointerdown", "focusin", "animationend"]) {
  find(".setup").addEventListener(event, () => uv.classList.remove("typing"));
}
onArrival(find("footer"), () => {
  find(".finish-line").animate({
    translate: ["-100% 0", "0 0"], opacity: [0, 1, 1, 0], offset: [0, .1, .8, 1],
  }, {duration: 1600, easing: "ease-in-out"});
});

const preview = find(".preview");
const historyPanel = find(".history");
const clamp = (value) => Math.min(1, Math.max(0, value));

function followScroll() {
  if (!motion.matches) return;
  const {top} = preview.getBoundingClientRect();
  const height = historyPanel.offsetHeight;
  const start = innerHeight - Math.min(height * .5, innerHeight * .42);
  const end = Math.max(innerHeight * .13, top + scrollY + innerHeight - document.body.offsetHeight);
  const progress = clamp((start - top) / Math.max(1, start - end));
  const entrance = clamp((innerHeight - top) / (innerHeight - start));
  terrain.style.translate = `0 ${12 * clamp(scrollY / terrain.offsetHeight)}%`;
  historyPanel.style.transform = `translateY(${36 * (1 - entrance)}px) scale(${.92 + .08 * entrance})`;
  historyPanel.style.setProperty("--day", progress * 100 + "%");
  historyPanel.style.setProperty("--tracking", clamp(Math.min(progress, 1 - progress) * 12));
}

window.addEventListener("scroll", followScroll, {passive: true});
window.addEventListener("resize", followScroll);
new ResizeObserver(followScroll).observe(document.body);
motion.addEventListener("change", () => {
  if (motion.matches) followScroll();
  else {
    for (const animation of document.getAnimations()) animation.cancel();
    terrain.style.removeProperty("translate");
    historyPanel.removeAttribute("style");
    uv.classList.remove("typing");
  }
});
followScroll();
