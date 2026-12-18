"use strict";

// The HTML list also works without JavaScript.
const rows = [...document.querySelectorAll(".records li")];
const yearOf = row => row.querySelector("time").dateTime.slice(0, 4);
const filter = document.querySelector(".filter select");
for (const year of new Set(rows.map(yearOf))) {
  filter.add(new Option(year + "年", year));
}
function showYear() {
  for (const row of rows) row.hidden = !!filter.value && yearOf(row) !== filter.value;
}
filter.parentElement.hidden = false;
filter.addEventListener("change", showYear);
window.addEventListener("pageshow", showYear);

// Different cross-sections of a wave on the original workshop backgrounds.
function drawCover(element, index) {
  const canvas = document.createElement("canvas");
  canvas.width = 340;
  canvas.height = 200;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  element.append(canvas);
  ctx.strokeStyle = "rgba(255,255,255,.68)";
  ctx.lineWidth = 1.5;
  for (let n = 0; n < 24; n++) {
    ctx.beginPath();
    for (let x = 0; x <= canvas.width; x += 2) {
      const phase = x / 65 + index * 1.8;
      const y = 99 + (n - 12) * 4 + 45 * Math.sin(phase + n / 10)
        + 25 * Math.cos(phase * 1.65 - n / 19);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}
document.querySelectorAll(".cover").forEach(drawCover);

// A turn travels along the flock. Each section banks around its own flight direction.
function drawFlock(canvas) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const control = document.querySelector("#motion");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const { sin, cos, random } = Math;
  // Scatter the birds through an ellipsoid with a denser front and loose edges.
  const birds = [];
  while (birds.length < 8400) {
    const u = 2 * random() - 1, v = 2 * random() - 1, w = 2 * random() - 1;
    if (u * u + v * v + w * w > 1) continue;
    const spread = .87 + .39 * random() ** 4;
    birds.push({
      u: u * spread + .19 * (1 - u * u), v: v * spread, w: w * spread,
      phase: random() * 6.28, rate: 1.5 + random() * 1.8, size: .72 + .62 * random(),
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0
    });
  }

  // Integrate the heading along the flight path, with turns reaching the tail last.
  const sections = Array.from({ length: 201 }, () => ({}));
  function steer(t) {
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < sections.length; i++) {
      const u = (i - 100) / 64;
      const time = t + 1.12 * u;
      const yaw = .54 * time + .72 * sin(1.08 * time - .2) + .31 * cos(.66 * time);
      const pitch = -.65 * cos(1.78 * time - .35) - .3 * sin(3.1 * time + .28);
      const bank = 1.21 * sin(1.31 * time - .35) + .64 * cos(2.64 * time + t * .38);
      const a = cos(yaw), b = sin(yaw), c = cos(pitch), d = sin(pitch);
      const s = sections[i];
      s.x = x;
      s.y = y;
      s.z = z;
      // Local side and up vectors, rotated around the direction of flight.
      const p = cos(bank), q = sin(bank);
      s.sideX = -b * p - a * d * q;
      s.sideY = c * q;
      s.sideZ = a * p - b * d * q;
      s.upX = b * q - a * d * p;
      s.upY = c * p;
      s.upZ = -a * q - b * d * p;
      x += a * c / 64;
      y += d / 64;
      z += b * c / 64;
    }
  }

  // Sample nearby pairs on a shifted 3D grid. Match velocities and keep some space.
  // One partner per bird bounds the work even when the flock turns tightly.
  const cells = new Uint16Array(64 ** 3);
  function align(dt) {
    cells.fill(0);
    const dx = random(), dy = random(), dz = random();
    for (let i = 0; i < birds.length; i++) {
      const a = birds[i];
      const cell = (Math.floor(18 * a.x + dx) & 63)
        + 64 * (Math.floor(18 * a.y + dy) & 63)
        + 4096 * (Math.floor(18 * a.z + dz) & 63);
      const b = birds[cells[cell] - 1];
      if (!b) {
        cells[cell] = i + 1;
        continue;
      }
      cells[cell] = 0;
      const x = a.x - b.x, y = a.y - b.y, z = a.z - b.z;
      const distance = Math.sqrt(x * x + y * y + z * z);
      const push = Math.max(0, .034 - distance) * 150 / (distance + .001);
      const vx = (5 * (b.vx - a.vx) + push * x) * dt;
      const vy = (5 * (b.vy - a.vy) + push * y) * dt;
      const vz = (5 * (b.vz - a.vz) + push * z) * dt;
      a.vx += vx; b.vx -= vx;
      a.vy += vy; b.vy -= vy;
      a.vz += vz; b.vz -= vz;
    }
  }

  function mix(a, b, f) {
    return a + (b - a) * f;
  }

  function fly(t, dt) {
    steer(t);
    if (dt) align(dt);
    const center = sections[100];
    for (const bird of birds) {
      const { u, v, w, rate, phase } = bird;
      const drift = t * rate * 1.45 + phase;
      const along = u + .16 * v + .029 * sin(drift);
      // Interpolate between neighboring sections so that banking stays continuous.
      const slot = 100 + 64 * along;
      const i = Math.floor(slot);
      const a = sections[i], b = sections[i + 1], f = slot - i;
      const across = (.48 + .1 * sin(4 * u - t)) * v + .025 * cos(drift * .8);
      const lift = (.109 + .032 * sin(6 * v - 3 * u + 2 * t)) * w + .017 * sin(drift * 1.6)
        + .1 * sin(4 * v + 2.7 * u - 1.7 * t) * v + .084 * cos(7 * u + 2.4 * v + 2 * t);
      const x = mix(a.x, b.x, f) - center.x
        + across * mix(a.sideX, b.sideX, f) + lift * mix(a.upX, b.upX, f);
      const y = mix(a.y, b.y, f) - center.y
        + across * mix(a.sideY, b.sideY, f) + lift * mix(a.upY, b.upY, f);
      const z = mix(a.z, b.z, f) - center.z
        + across * mix(a.sideZ, b.sideZ, f) + lift * mix(a.upZ, b.upZ, f);
      if (!dt) {
        bird.x = x;
        bird.y = y;
        bird.z = z;
        continue;
      }
      // Ease into a turn with a slightly different reaction time for each bird.
      const response = 10 + rate;
      const damping = Math.exp(-2 * response * dt);
      const gain = (1 - damping) * response * .5;
      bird.vx = damping * bird.vx + gain * (x - bird.x);
      bird.vy = damping * bird.vy + gain * (y - bird.y);
      bird.vz = damping * bird.vz + gain * (z - bird.z);
      bird.x += bird.vx * dt;
      bird.y += bird.vy * dt;
      bird.z += bird.vz * dt;
    }
  }

  let elapsed = .14;
  const layers = Array.from({ length: 24 }, (_, i) => ({
    color: `hsl(${193 + i * 1.69} 92% ${53 - .6 * i}% / ${.46 + i * .019})`,
    points: []
  }));

  // A fixed view. Compress the edges gently without tracking or rescaling the flock.
  function project() {
    for (const layer of layers) layer.points.length = 0;
    for (const bird of birds) {
      const perspective = 1 + .18 * bird.z;
      bird.px = .5 + .49 * Math.tanh(1.21 * bird.x * perspective);
      bird.py = .5 + .49 * Math.tanh(1.15 * bird.y * perspective);
      const depth = Math.max(0, Math.min(layers.length - 1, Math.round(12 + 17 * bird.z)));
      layers[depth].points.push(bird);
    }
  }

  function render() {
    const { width, height } = canvas;
    const size = 2.03 * (width / 550) ** .82;
    context.clearRect(0, 0, width, height);
    for (const layer of layers) {
      context.fillStyle = layer.color;
      for (const bird of layer.points) {
        const r = size * bird.size * (1 + .31 * bird.z);
        context.fillRect(width * bird.px, height * bird.py, r, r);
      }
    }
  }
  fly(elapsed, 0);
  project();

  // Suspend work when the illustration is outside the viewport.
  let paused = reduceMotion.matches;
  let visible = false;
  let frame, last;
  function tick(now) {
    const dt = Math.min(now - last, 32) * .00056;
    if (dt > 0) {
      last = now;
      elapsed += dt;
      fly(elapsed, dt);
      project();
      render();
    }
    frame = requestAnimationFrame(tick);
  }
  function update() {
    cancelAnimationFrame(frame);
    control.classList.toggle("paused", paused);
    control.setAttribute("aria-label", paused ? "アニメーションを再生" : "アニメーションを一時停止");
    if (visible && !paused) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  new ResizeObserver(() => {
    const ratio = Math.min(window.devicePixelRatio, 2);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    render();
  }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(canvas);
  reduceMotion.addEventListener("change", () => {
    paused = reduceMotion.matches;
    update();
  });
  control.addEventListener("click", () => {
    paused = !paused;
    update();
  });
  control.hidden = false;
}
drawFlock(document.querySelector("#organism"));
