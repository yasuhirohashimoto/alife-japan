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

// A visual model, not a reproduction of measured trajectories.
// Local escape propagation: Papadopoulou et al. (2026), doi:10.1038/s42003-026-10173-4.
// Nonlinear speed control: Cavagna et al. (2022), doi:10.1038/s41467-022-29883-4.
// Coordinates are in metres relative to a window moving at steady cruise speed.
// Positions are free: birds exchange neighbours as they shear past one another.
function makeFlock(count) {
  const { random, sin, cos, sqrt, floor, max, min } = Math;
  const field = () => new Float32Array(count);
  const x = field(), y = field(), z = field();
  const vx = field(), vy = field(), vz = field();
  const ax = field(), ay = field(), az = field();
  const phase = field(), size = field(), reaction = field();
  const start = field(), sign = field(), bank = field(), cruise = field();
  const speed = 9;
  const step = 1 / 30;
  let tick = 0;

  // A loose, thick aggregation, with small variations in individual speed.
  for (let i = 0; i < count; i++) {
    let a, b, c;
    do {
      a = 2 * random() - 1;
      b = 2 * random() - 1;
      c = 2 * random() - 1;
    } while (a*a + b*b + c*c > 1);
    const spread = .91 + .36 * random() ** 5;
    x[i] = 21 * (a + .21*(1-a*a)) * spread + 2 * c;
    y[i] = (5.8 * b + 1.8 * c + 3.7 * sin(4.8 * a + .56) - 6.7 * a) * spread;
    z[i] = 7.8 * c * spread + 4 * sin(4 * a - .8);
    vx[i] = -.35 + b * 2.5 + sin(3 * c);
    vy[i] = -2.7 * cos(3 * a) + c;
    vz[i] = speed + b + .8 * random();
    phase[i] = 2 * Math.PI * random();
    cruise[i] = 10.4 + .28 * sin(phase[i]);
    size[i] = .72 + random() * .6;
    reaction[i] = .045 + .05 * random();
    start[i] = -10;
  }

  // Keep up to seven visible neighbours. Rebuild one third of the lists per tick.
  const k = 7;
  const near = new Int16Array(count * k);
  const dist = new Float32Array(k);
  const cells = new Int16Array(32 * 32 * 32);
  const next = new Int16Array(count);
  // A 32-cell span exceeds the flight area. Distances are always in world space.
  const key = (a, b, c) => (a & 31) + ((b & 31) << 5) + ((c & 31) << 10);
  const width = 1.85;
  function sense() {
    cells.fill(-1);
    for (let i = 0; i < count; i++) {
      const cell = key(floor(x[i]/width), floor(y[i]/width), floor(z[i]/width));
      next[i] = cells[cell];
      cells[cell] = i;
    }
    const stride = tick ? 3 : 1;
    for (let i = tick % stride; i < count; i += stride) {
      const a = floor(x[i]/width), b = floor(y[i]/width), c = floor(z[i]/width);
      const base = i * k;
      const blindCone = .84 * (vx[i]**2 + vy[i]**2 + vz[i]**2);
      let n = 0;
      for (let u = a-1; u <= a+1; u++) {
        for (let v = b-1; v <= b+1; v++) {
          for (let w = c-1; w <= c+1; w++) {
            for (let j = cells[key(u,v,w)]; j >= 0; j = next[j]) {
              if (i === j) continue;
              const dx = x[j]-x[i], dy = y[j]-y[i], dz = z[j]-z[i];
              const d = dx*dx + dy*dy + dz*dz;
              if (d > 36 || (n === k && d >= dist[k-1])) continue;
              const dot = dx*vx[i] + dy*vy[i] + dz*vz[i];
              if (dot < 0 && dot*dot > d*blindCone) continue;
              let q = min(n, k-1);
              while (q && dist[q-1] > d) {
                dist[q] = dist[q-1];
                near[base + q] = near[base + q-1];
                q--;
              }
              dist[q] = d;
              near[base+q] = j;
              if (n < k) n++;
            }
          }
        }
      }
      if (n < k) near[base+n] = -1;
    }
  }

  // Only a small patch at the edge reacts first. Each bird can join a wave once.
  let cue = .5, lastCue = 0, dive = 1, turn = 1;
  function alarm(t) {
    lastCue = t;
    cue = t + 2.9 + random() * 2.2;
    const side = random() < .5 ? 1 : -1;
    const level = 12 * random() - 6;
    const flank = 14 * random() - 7;
    const fork = random() < .53;
    dive = random() > .34 ? 1 : -.83;
    turn = -side * (.4 + .65 * random());
    let closest = Infinity, seed = 0;
    for (let i = 0; i < count; i++) {
      const d = (x[i] - side*22)**2 + (y[i]-level)**2 + (z[i]-flank)**2;
      if (d < closest) {
        closest = d;
        seed = i;
      }
    }
    for (let i = 0; i < count; i++) {
      const d = (x[i]-x[seed])**2 + (y[i]-y[seed])**2 + (z[i]-z[seed])**2;
      if (d < 34) start[i] = t + reaction[i];
      sign[i] = fork && z[i] < flank * .4 ? -.75 : 1;
    }
  }

  function advance() {
    const t = tick * step;
    sense();
    if (t >= cue) alarm(t);
    for (let i = 0; i < count; i++) {
      const a = x[i], b = y[i], c = z[i];
      const u = vx[i], v = vy[i], w = vz[i];
      let dx = 0, dy = 0, dz = 0, du = 0, dv = 0, dw = 0;
      let n = 0;
      for (let q = i*k; q < i*k+k; q++) {
        const j = near[q];
        if (j < 0) break;
        const rx = x[j]-a, ry = y[j]-b, rz = z[j]-c;
        const r = sqrt(rx*rx + ry*ry + rz*rz + .0001);
        const push = 10 * min(0, r-1.36) / r + .43 * max(0, r-1.83) / r;
        dx += rx*push;
        dy += ry*push;
        dz += rz*push;
        du += vx[j]-u;
        dv += vy[j]-v;
        dw += vz[j]-w;
        if (start[i] < lastCue && start[j] >= lastCue && start[j] <= t && t < start[j] + .28) {
          start[i] = t + reaction[i];
        }
        n++;
      }
      // Small differences relax gently, while sharper turns recruit neighbours faster.
      const mean = 1 / max(1, n);
      const align = mean * (4 + min(5, .16 * (du*du+dv*dv+dw*dw)*mean*mean));
      const age = t - start[i];
      // A quick bank precedes the longer dive or climbing turn.
      const roll = age > 0 && age < .55 ? turn * sign[i] * sin(Math.PI * age / .55) : 0;
      const pulse = age > 0 && age < 1.2 ? sign[i] * sin(Math.PI * age / 1.2) : 0;
      const noise = phase[i] + t * 2.7;
      const norm = sqrt(u*u + v*v + w*w);
      const delta = cruise[i] - norm;
      const thrust = (.55 + .22*delta*delta) * delta / max(1, norm);
      // Local changes in airflow break symmetry. Soft confinement keeps the flock
      // in view without moving the camera or assigning target positions.
      const gustX = 4.3*sin(.83*t + c*.31 + b*.14) + 1.7*cos(noise);
      const gustY = 3.6*sin(1.17*t + .17*a + c*.21) + 1.45*cos(.33*t - .38*a + b*.13) + 1.8*sin(noise);
      const gustZ = 3.2*cos(.78*t - b*.32 + a*.15) + 1.4*sin(1.3*noise);
      const fx = dx + du*align + thrust*u + 4 * roll + 5 * turn * pulse
        - .04*a - .51*u - .0003*a*a*a + gustX;
      const fy = dy + dv*align + thrust*v + 13 * dive * pulse
        - .34*b - .68*v - .003*b*b*b + gustY;
      const fz = dz + dw*align + thrust*w
        - .3*c - .67*(w-speed) - .002*c*c*c + gustZ;
      const cap = min(1, 17/sqrt(fx*fx + fy*fy + fz*fz));
      ax[i] = fx*cap;
      ay[i] = fy*cap;
      az[i] = fz*cap;
      bank[i] += .3 * (ax[i] / 9.81 + .65 * roll - bank[i]);
    }
    for (let i = 0; i < count; i++) {
      vx[i] += step * ax[i];
      vy[i] += step * ay[i];
      vz[i] += step * az[i];
      x[i] += step * vx[i];
      y[i] += step * vy[i];
      z[i] += step * (vz[i] - speed);
    }
    tick++;
  }
  return { x, y, z, vx, vy, vz, size, bank, advance, step, speed };
}

function drawFlock(canvas) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const control = document.querySelector("#motion");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const stacked = window.matchMedia("(max-width: 740px)");
  const area = canvas.clientWidth * canvas.clientHeight;
  const count = Math.max(1800, Math.min(3600, Math.round(area / 52)));
  const { x, y, z, vx, vy, vz, size, bank, advance, step, speed } = makeFlock(count);

  // Batch the short strokes by depth. The projected wing area changes on a bank.
  const layers = 16;
  const heads = new Int16Array(layers), next = new Int16Array(count);
  const colors = Array.from({ length: layers }, (_, i) =>
    `hsl(${195 + 2.28*i} 91% ${50 - .82*i}% / ${.62 + .024*i})`);
  let remainder = 0, span = 0;
  function render() {
    const { width, height } = canvas;
    const mobile = stacked.matches;
    const scale = Math.sqrt(span * height / (count * 54));
    const lag = step - remainder;
    heads.fill(-1);
    for (let i = 0; i < count; i++) {
      const layer = Math.max(0, Math.min(layers-1, Math.floor(8 + z[i]*.74 + Math.abs(bank[i])*3.5)));
      next[i] = heads[layer];
      heads[layer] = i;
    }
    context.clearRect(0, 0, width, height);
    context.lineCap = "round";
    for (let layer = 0; layer < layers; layer++) {
      context.strokeStyle = colors[layer];
      context.lineWidth = scale * (1.22 + .052 * layer);
      context.beginPath();
      for (let i = heads[layer]; i >= 0; i = next[i]) {
        // Fixed framing lets birds cross the edges without tracking the flock.
        const depth = 1 + .017 * (z[i] - (vz[i]-speed)*lag);
        const u = (x[i] - vx[i]*lag) * depth / 23;
        const v = (y[i] - vy[i]*lag) * depth / 15;
        const px = span * (mobile ? .5 + .54*u : .63 - .42*u + .16*v);
        const py = height * (.47 + .54*v);
        const tilt = bank[i] + .04 * vy[i];
        const r = scale * size[i] * depth * (.87 + .51 * Math.abs(tilt)) / Math.sqrt(1 + tilt*tilt);
        context.moveTo(px-r, py-tilt*r);
        context.lineTo(px+r, py+tilt*r);
      }
      context.stroke();
    }
  }

  // Integrate at 30 Hz, draw at display cadence, and never chase a long backlog.
  let paused = reduceMotion.matches;
  let visible = false;
  let frame, last;
  function tick(now) {
    frame = requestAnimationFrame(tick);
    // Skip redundant paints on high-refresh displays. Advance by actual elapsed time.
    if (now - last < 11) return;
    remainder += Math.min((now - last) / 1000, 2 * step);
    last = now;
    while (remainder >= step) {
      advance();
      remainder -= step;
    }
    render();
  }
  function update() {
    cancelAnimationFrame(frame);
    control.classList.toggle("paused", paused);
    control.setAttribute("aria-label", paused ? "アニメーションを再生" : "アニメーションを一時停止");
    if (visible && !paused && !document.hidden) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  new ResizeObserver(() => {
    const ratio = Math.min(window.devicePixelRatio, 2);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    // On wide screens the extra canvas is just room for the flock to fly out.
    span = Math.min(canvas.width, canvas.parentElement.clientWidth * ratio * 1.12);
    render();
  }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(canvas);
  document.addEventListener("visibilitychange", update);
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
