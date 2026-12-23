const find = (selector) => document.querySelector(selector);
const plot = find("#plot");
const metric = find("#metric");
const axis = find("#axis");
const points = workout.points;
const last = points.length - 1;
let selected = 0;
let coordinates = [];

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
metric.addEventListener("change", draw);
axis.addEventListener("change", draw);

const expand = find("#expand");

function breakdown(view, expanded = false) {
  const effort = view === "efforts";
  const lap = view === "laps";
  const headings = effort
    ? ["Distance", "Time", "Pace (min/km)"]
    : [lap ? "Lap" : "Split", "Distance (km)", lap ? "Time" : "Moving time", "Pace (min/km)", "Avg HR (bpm)"];
  const rows = workout[view];
  const fastest = Math.min(...rows.map((row) => row[2]));
  const table = find("#results");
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
  expand.hidden = rows.length <= 6;
  expand.setAttribute("aria-expanded", expanded);
  find("#expand span").textContent = expanded ? "Show fewer" : `Show all ${rows.length} ${view}`;
  expand.onclick = () => breakdown(view, !expanded);
}

function choices(selector, change) {
  const buttons = document.querySelectorAll(selector + " .choices button");
  for (const button of buttons) {
    button.addEventListener("click", () => {
      for (const other of buttons) other.setAttribute("aria-pressed", other === button);
      change(button.value);
    });
  }
}

draw();
breakdown("splits");
choices(".breakdown", breakdown);
find(".analysis").hidden = false;

const command = find("#command");
const copyLabel = find("#copy span");
find(".setup .choices").hidden = false;
find("#copy").hidden = false;
let resetCopy;
choices(".setup", (method) => {
  const docker = method === "docker";
  find("#tool").href = docker ? "https://docs.docker.com/get-started/get-docker/" : "https://docs.astral.sh/uv/getting-started/installation/";
  find("#tool").textContent = docker ? "Docker" : "uv";
  copyLabel.textContent = "Copy";
  command.textContent = docker
    ? "docker run --name makerundev -p 127.0.0.1:8000:8000 -v makerundev-data:/data ghcr.io/tanhtruong/makerundev-server"
    : "uvx makerundev-server";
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
