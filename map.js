// map.js - page 3: the interactive star map, chips and details panel.
// It reuses functions from app.js (findBirthStars, lightLeftDate, ...).
(function () {
  // Load the stylesheet for this page.
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "map.css";
  document.head.appendChild(link);

  const screen = document.getElementById("screen-map");
  screen.innerHTML = `
    <div class="map-layout">
      <div class="map-main">
        <div class="map-head">
          <button class="back" id="map-back">← Change date</button>
          <h2>Your birth-light map</h2>
          <p class="sub" id="map-sub"></p>
          <span id="map-summary" hidden></span>
        </div>
        <div class="map-stage" id="map-stage">
          <canvas id="map-canvas"></canvas>
          <div class="tooltip" id="map-tip"></div>
          <div class="legend">
            <span><i class="dot cyan"></i>You (Earth)</span>
            <span><i class="dot amber"></i>Birth-light star</span>
            <span><i class="dot halo"></i>Has known planets</span>
          </div>
          <div class="hint">Drag to rotate and tilt · click a star to open it</div>
        </div>
        <div class="chips-title">Your stars, closest to your birthday first</div>
        <div class="chips" id="map-chips"></div>
      </div>
      <aside class="glass info" id="map-info"></aside>
    </div>`;

  const canvas = document.getElementById("map-canvas");
  const ctx = canvas.getContext("2d");
  const stage = document.getElementById("map-stage");
  const tip = document.getElementById("map-tip");
  const info = document.getElementById("map-info");
  const chipsBox = document.getElementById("map-chips");

  let stars = [];                 // our star objects (with screen positions)
  let birth, today, ageLy, ringStep, maxR, fit = 10;
  let yaw = 0.5, tilt = 1.0;      // view angles (radians)
  let autoSpin = true, dragging = false, moved = 0, last = null;
  let selected = null, hovered = null;
  let width = 0, height = 0, dpr = 1, running = false;

  // ---------- small helpers ----------
  const esc = t => String(t).replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const longDate = d => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const shortName = s => s.name.startsWith("Gaia ") ? "Gaia …" + s.id.slice(-6) : s.name;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // A rough star type from Gaia's colour measurement (bp_rp). Redder = cooler.
  function starType(c) {
    if (c === null || c === undefined || isNaN(c)) return "Colour unknown";
    if (c < 0.4) return "White star (A/F type)";
    if (c < 0.75) return "Yellow-white star (F/G type)";
    if (c < 1.0) return "Yellow star, Sun-like (G type)";
    if (c < 1.8) return "Orange dwarf (K type)";
    return "Red dwarf (M type)";
  }

  function timing(days) {
    const n = Math.abs(days);
    if (n === 0) return "on the very day you were born";
    const unit = n <= 60 ? `${n} day${n > 1 ? "s" : ""}` : `about ${Math.round(n / 30.44)} months`;
    return days > 0 ? `${unit} after you were born` : `${unit} before you were born`;
  }

  // ---------- starting the map ----------
  function startMap(birthDate) {
    birth = birthDate;
    today = todayAtMidnight();
    ageLy = ageInLightYears(birth, today);
    const result = findBirthStars(ageLy);

    stars = result.stars.map(s => {
      const left = lightLeftDate(s.distance_ly, today);
      const days = Math.round((left - birth) / MS_PER_DAY);
      const angle = s.ra * Math.PI / 180;            // real direction in the sky (right ascension)
      const dec = s.dec * Math.PI / 180;
      return {
        s: s, left: left, days: days,
        x: s.distance_ly * Math.cos(angle),
        y: s.distance_ly * Math.sin(angle),
        z: s.distance_ly * Math.sin(dec) * 0.18,     // height squeezed so stars stay near the ring
        px: 0, py: 0, pf: 1, depth: 0
      };
    });

    // Rings every 10 light-years for young ages, every 25 for older ages.
    ringStep = ageLy <= 45 ? 10 : 25;
    maxR = Math.max(ageLy + 3, ringStep * 2);

    let sub = `Age ${ageLy.toFixed(2)} light-years · ${stars.length} stars shown`;
    if (result.window > START_WINDOW) sub += ` · search widened to ±${result.window} ly because few stars sit at exactly your age`;
    if (result.total > stars.length) sub += ` · the ${stars.length} closest of ${result.total}`;
    document.getElementById("map-sub").textContent = sub;

    // Buttons under the map, closest to your birthday first.
    const ordered = stars.slice().sort((a, b) => Math.abs(a.days) - Math.abs(b.days));
    chipsBox.innerHTML = "";
    ordered.forEach(st => {
      const b = document.createElement("button");
      b.className = "chip" + (st.s.n_planets > 0 ? " has-planets" : "");
      b.textContent = shortName(st.s);
      b.title = `${st.s.distance_ly.toFixed(2)} light-years`;
      b.dataset.id = st.s.id;
      b.addEventListener("click", () => { selectStar(st); scrollInfoIntoView(); });
      chipsBox.appendChild(b);
    });

    selected = null; hovered = null; autoSpin = true;
        const firstPick = ordered.find(st => st.s.n_planets > 0) || ordered.find(st => !st.s.name.startsWith("Gaia ")) || ordered[0];
    if (ordered.length) selectStar(firstPick);
    else showEmpty();

    requestAnimationFrame(() => { resize(); startLoop(); });
  }

  function showEmpty() {
    info.innerHTML = `<div class="info-tag">NO STARS YET</div>
      <h3>Too young for our map</h3>
      <p class="story">The nearest star to the Sun is about 4.2 light-years away, so there are no
      stars at your age yet. Try an older birth date, such as a friend or parent.</p>`;
  }

  // ---------- the details panel ----------
  function selectStar(st) {
    selected = st;
    const s = st.s;
    const named = !s.name.startsWith("Gaia ");
    const err = s.distance_err_ly < 0.001 ? "< 0.001" : s.distance_err_ly.toFixed(3);
    const naked = s.g_mag < 6 ? `Visible to the naked eye (magnitude ${s.g_mag})`
                              : `Too faint for the naked eye (magnitude ${s.g_mag})`;
    const planetNames = s.planets ? s.planets.split("; ") : [];
    const daysText = st.days === 0 ? "the very day you were born" : timing(st.days);

    let planetLine = "No planets are confirmed around it yet, but the search is far from finished.";
    if (s.n_planets > 0) {
      planetLine = `Astronomers have confirmed ${s.n_planets} planet${s.n_planets > 1 ? "s" : ""} around it, ` +
                   `worlds lit by the very star whose light is reaching you.`;
    }
    const nm = named ? s.name : "a faint star catalogued as Gaia …" + s.id.slice(-6);
    const story = `On ${longDate(st.left)}, ${timing(st.days)}, a ray of light set off from ${nm}. ` +
      `It has been crossing space for ${s.distance_ly.toFixed(1)} years, at 299,792 km every second, ` +
      `and tonight it arrives at Earth. ${planetLine}`;

    info.innerHTML = `
      <div class="info-tag">BIRTH-LIGHT STAR</div>
      <h3>${esc(named ? s.name : "Unnamed star")}</h3>
      <div class="info-id">Gaia DR3 ${esc(s.id)}</div>
      <div class="light-date">
        <small>The light reaching you tonight left on</small>
        <b>${longDate(st.left)}</b>
        <span>${esc(daysText)}</span>
      </div>
      <dl class="facts">
        <div><dt>Distance</dt><dd>${s.distance_ly.toFixed(2)} ly <small>± ${err}</small></dd></div>
        <div><dt>Star type</dt><dd>${esc(starType(s.bp_rp))}</dd></div>
        <div><dt>Known planets</dt><dd>${s.n_planets > 0 ? s.n_planets : "None yet"}</dd></div>
        <div><dt>Brightness</dt><dd>${esc(naked)}</dd></div>
      </dl>
      ${planetNames.length ? `<div class="planet-tags">${planetNames.map(p => `<span>${esc(p)}</span>`).join("")}</div>` : ""}
      <p class="story">${esc(story)}</p>
      <p class="fine">Type is estimated from the star's colour. Distance error comes from Gaia's parallax.</p>`;

    chipsBox.querySelectorAll(".chip").forEach(c => c.classList.toggle("active", c.dataset.id === s.id));
  }

  function scrollInfoIntoView() {
    if (window.innerWidth <= 900) info.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // ---------- 3D to 2D projection ----------
  function resize() {
    const r = stage.getBoundingClientRect();
    width = r.width; height = r.height;
    dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    fit = Math.min(width, height) * (width < 500 ? 0.34 : 0.46) / maxR;     // pixels per light-year (smaller map on phones)
  }

  // Turn a point (x, y, z in light-years) into a screen position.
  // yaw turns the map around, tilt changes the viewing angle from above to the side.
  function project(x, y, z) {
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const x1 = x * ca - y * sa, y1 = x * sa + y * ca;
    const ce = Math.cos(tilt), se = Math.sin(tilt);
    const depth = y1 * ce - z * se;                  // smaller = closer to you
    const D = 3 * maxR;
    const f = D / (D + depth);                       // perspective: far things are smaller
    return { sx: width / 2 + x1 * fit * f, sy: height / 2 - (z * ce + y1 * se) * fit * f, f: f, depth: depth };
  }

  // ---------- drawing ----------
  function ringPath(r) {
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const a = i / 120 * Math.PI * 2;
      const p = project(r * Math.cos(a), r * Math.sin(a), 0);
      if (i === 0) ctx.moveTo(p.sx, p.sy); else ctx.lineTo(p.sx, p.sy);
    }
  }

  function drawRings() {
    ctx.font = "12px Inter, sans-serif";
    for (let r = ringStep; r < ageLy + ringStep * 0.9; r += ringStep) {
      if (Math.abs(r - ageLy) < ringStep * 0.12) continue;      // skip a ring hiding under the amber one
      ringPath(r);
      ctx.strokeStyle = "rgba(160, 190, 255, .28)";
      ctx.lineWidth = 1;
      ctx.stroke();
      const p = project(r * Math.cos(-yaw), r * Math.sin(-yaw), 0);   // label on the right side
      ctx.fillStyle = "rgba(169, 179, 214, .8)";
      ctx.textAlign = "left";
      ctx.fillText(r + " ly", p.sx + 6, p.sy + 4);
    }
    // the glowing amber ring at your age
    ringPath(ageLy);
    ctx.shadowColor = "rgba(255, 181, 71, .9)";
    ctx.shadowBlur = 18;
    ctx.strokeStyle = "rgba(255, 181, 71, .9)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.shadowBlur = 0;
    const p = project(ageLy * Math.cos(Math.PI - yaw), ageLy * Math.sin(Math.PI - yaw), 0);
    ctx.fillStyle = "#FFB547";
    ctx.textAlign = "right";
    ctx.fillText("Your age · " + ageLy.toFixed(1) + " ly", p.sx - 8, p.sy + 4);
  }

  function drawEarth() {
    const p = project(0, 0, 0);
    const r = 15 * p.f;
    let g = ctx.createRadialGradient(p.sx, p.sy, 0, p.sx, p.sy, r * 4);
    g.addColorStop(0, "rgba(92, 214, 255, .5)");
    g.addColorStop(1, "rgba(92, 214, 255, 0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.sx, p.sy, r * 4, 0, 6.2832); ctx.fill();
    g = ctx.createRadialGradient(p.sx - r * .35, p.sy - r * .4, 1, p.sx, p.sy, r);
    g.addColorStop(0, "#d9f6ff"); g.addColorStop(.35, "#5CD6FF");
    g.addColorStop(.7, "#1f7fc4"); g.addColorStop(1, "#06143a");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.sx, p.sy, r, 0, 6.2832); ctx.fill();
    ctx.fillStyle = "#5CD6FF";
    ctx.font = "600 12px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("You", p.sx, p.sy + r + 16);
  }

  function drawStar(st) {
    const isSel = st === selected, isHov = st === hovered;
    const r = 6.5 * st.pf * (isHov ? 1.35 : 1);
    ctx.globalAlpha = 0.55 + 0.45 * clamp((st.pf - 0.7) / 0.7, 0, 1);   // far stars are dimmer
    const g = ctx.createRadialGradient(st.px, st.py, 0, st.px, st.py, r * 4.5);
    g.addColorStop(0, "rgba(255, 200, 110, .95)");
    g.addColorStop(.25, "rgba(255, 181, 71, .45)");
    g.addColorStop(1, "rgba(255, 181, 71, 0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(st.px, st.py, r * 4.5, 0, 6.2832); ctx.fill();
    ctx.fillStyle = "#FFE2A8";
    ctx.beginPath(); ctx.arc(st.px, st.py, r, 0, 6.2832); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(st.px - r * .3, st.py - r * .3, r * .4, 0, 6.2832); ctx.fill();
    if (st.s.n_planets > 0) {                         // purple halo = has known planets
      ctx.strokeStyle = "#B79CFF"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(st.px, st.py, r * 2.1, 0, 6.2832); ctx.stroke();
    }
    if (isSel) {
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(st.px, st.py, r * 2.9, 0, 6.2832); ctx.stroke();
      ctx.font = "600 13px Inter, sans-serif";
      ctx.fillStyle = "#E8ECF8";
      const label = shortName(st.s);
      if (st.px > width - 150) { ctx.textAlign = "right"; ctx.fillText(label, st.px - r * 3.4, st.py + 4); }
      else { ctx.textAlign = "left"; ctx.fillText(label, st.px + r * 3.4, st.py + 4); }
    }
    ctx.globalAlpha = 1;
  }

  function draw() {
    if (autoSpin && !dragging && !hovered) yaw += 0.0025;     // slow gentle spin until you touch it
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    drawRings();

    const items = [{ type: "earth", depth: 0 }];
    stars.forEach(st => {
      const p = project(st.x, st.y, st.z);
      st.px = p.sx; st.py = p.sy; st.pf = p.f; st.depth = p.depth;
      items.push({ type: "star", st: st, depth: p.depth });
    });

    if (selected) {                                           // dashed light ray from the chosen star to Earth
      const e = project(0, 0, 0);
      ctx.setLineDash([4, 6]);
      ctx.strokeStyle = "rgba(255, 181, 71, .55)";
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(selected.px, selected.py); ctx.lineTo(e.sx, e.sy); ctx.stroke();
      ctx.setLineDash([]);
    }

    items.sort((a, b) => b.depth - a.depth);                  // far things first, near things on top
    items.forEach(it => { if (it.type === "earth") drawEarth(); else drawStar(it.st); });
  }

  function startLoop() {
    if (running) return;
    running = true;
    (function frame() {
      if (!screen.classList.contains("active")) { running = false; return; }
      draw();
      requestAnimationFrame(frame);
    })();
  }

  // ---------- mouse and touch ----------
  function pick(x, y) {
    let best = null, bestD = 1e9;
    stars.forEach(st => {
      const d = Math.hypot(st.px - x, st.py - y);
      if (d < Math.max(14, 6.5 * st.pf * 2.2) && d < bestD) { best = st; bestD = d; }
    });
    return best;
  }
  function pointer(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  canvas.addEventListener("pointerdown", e => {
    dragging = true; moved = 0; autoSpin = false;
    last = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", e => {
    const p = pointer(e);
    if (dragging) {
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      moved += Math.abs(dx) + Math.abs(dy);
      yaw += dx * 0.008;
      tilt = clamp(tilt + dy * 0.006, 0.3, 1.5);
    }
    hovered = pick(p.x, p.y);
    if (hovered && !dragging) {
      tip.innerHTML = `<b>${esc(shortName(hovered.s))}</b><br>${hovered.s.distance_ly.toFixed(2)} light-years`;
      tip.style.transform = `translate(${Math.min(p.x + 14, width - 190)}px, ${p.y + 14}px)`;
      tip.classList.add("show");
    } else {
      tip.classList.remove("show");
    }
  });
  canvas.addEventListener("pointerup", e => {
    dragging = false;
    if (moved < 6) {                                          // a tap or click, not a drag
      const p = pointer(e);
      const st = pick(p.x, p.y);
      if (st) { selectStar(st); scrollInfoIntoView(); }
    }
  });
  canvas.addEventListener("pointerleave", () => { hovered = null; tip.classList.remove("show"); });
  window.addEventListener("resize", () => { if (screen.classList.contains("active")) resize(); });

  document.getElementById("map-back").addEventListener("click", () => goTo("date"));

  // When "Launch the light" is pressed on page 2, build the map for that date.
  document.getElementById("launch").addEventListener("click", () => {
    if (chosenBirth) startMap(chosenBirth);
  });
})();
