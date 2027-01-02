// card.js - the last page: a downloadable birthday-star card (1080 x 1920 PNG) with your photo.
// It adds a "Make my card" button to the star panel on the map page.
(function () {
  // ---------- star kinds, guessed from Gaia's colour measurement (bp_rp) ----------
  const KINDS = [
    { max: 0.4, rgb: [200, 220, 255], letter: "A/F", label: "WHITE STAR", phrase: "a hot, bright white star",
      text: "Much hotter and brighter than the Sun. Stars like this burn fast and live much shorter lives." },
    { max: 0.75, rgb: [255, 245, 215], letter: "F/G", label: "YELLOW-WHITE STAR", phrase: "a yellow-white star",
      text: "A little hotter and brighter than our Sun, shining with a pale yellow-white light." },
    { max: 1.0, rgb: [255, 226, 140], letter: "G", label: "SUN-LIKE STAR", phrase: "a yellow, Sun-like star",
      text: "A star much like our own Sun: yellow, steady and warm." },
    { max: 1.8, rgb: [255, 170, 90], letter: "K", label: "ORANGE DWARF", phrase: "a cooler, orange dwarf star",
      text: "Smaller and cooler than the Sun, and very steady. Such stars can shine for a very long time." },
    { max: Infinity, rgb: [255, 110, 60], letter: "M", label: "RED DWARF", phrase: "a small, cool red dwarf",
      text: "The most common kind of star in our galaxy: far dimmer than the Sun, and too faint to see without a telescope." }
  ];
  const UNKNOWN = { rgb: [255, 200, 120], letter: "?", label: "TYPE UNKNOWN", phrase: "a nearby star",
    text: "Gaia could not measure this star’s colour well enough to tell its type." };

  function kindOf(c) {
    if (c === null || c === undefined || isNaN(c)) return UNKNOWN;
    return KINDS.find(k => c < k.max);
  }

  // ---------- the page: styles and markup ----------
  const style = document.createElement("style");
  style.textContent = `
    .card-layout { min-height: 100vh; max-width: 960px; margin: 0 auto; padding: 28px 5vw;
                   display: grid; grid-template-columns: minmax(0, 360px) 1fr; gap: 48px; align-items: center; }
    #card-canvas { width: 100%; height: auto; display: block; border-radius: 18px;
                   box-shadow: 0 20px 70px rgba(0, 0, 0, .55), 0 0 0 1px rgba(247, 239, 226, .14); }
    .card-controls h2 { font-size: 2.3rem; margin: 12px 0 8px; }
    .card-controls input[type=text] { width: 100%; margin: 18px 0 6px; font: inherit; font-size: 1.05rem;
      color: var(--text); padding: 13px 14px; background: rgba(255, 255, 255, .07);
      border: 1px solid rgba(190, 210, 255, .3); border-radius: 12px; }
    .card-controls input[type=text]:focus { outline: none; border-color: var(--cyan); }
    .card-controls label.btn { display: block; text-align: center; margin-top: 12px; }
    .card-note { margin-top: 18px; color: var(--muted); font-size: .8rem; line-height: 1.5; }
    @media (max-width: 800px) {
      .card-layout { grid-template-columns: 1fr; gap: 24px; padding-top: 20px; }
      #card-canvas { max-width: 340px; margin: 0 auto; }
    }`;
  document.head.appendChild(style);

  const screen = document.createElement("section");
  screen.className = "screen";
  screen.id = "screen-card";
  screen.innerHTML = `
    <div class="card-layout">
      <canvas id="card-canvas" width="1080" height="1920"></canvas>
      <div class="card-controls">
        <button class="back" id="card-back">← Back to the map</button>
        <h2>Your birthday star card</h2>
        <p class="sub">Add your name and photo, then save the card to your phone or laptop.
          Your photo stays on your device and is never uploaded.</p>
        <input id="card-name" type="text" maxlength="28" placeholder="Your name">
        <label class="btn ghost" for="card-photo">Add your photo</label>
        <input id="card-photo" type="file" accept="image/*" hidden>
        <button class="btn primary wide" id="card-download">Download card (PNG)</button>
        <button class="btn ghost wide" id="card-share" hidden>Share…</button>
        <p class="card-note">The star picture is an artist’s impression, coloured from Gaia’s colour
          measurement. The star type is an estimate from that colour.</p>
      </div>
    </div>`;
  document.body.appendChild(screen);

  const canvas = document.getElementById("card-canvas");
  const ctx = canvas.getContext("2d");
  let star = null, birth = null, left = null, photo = null;

  // ---------- small helpers ----------
  const longDate = d => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const hash = s => [...s].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  function rng(seed) {                         // a repeatable "random" generator, so a star always gets the same sky
    let t = seed >>> 0;
    return () => (t = (t * 1664525 + 1013904223) >>> 0) / 4294967296;
  }
  const spacing = px => { if ("letterSpacing" in ctx) ctx.letterSpacing = px + "px"; };

  function wrap(text, x, y, maxW, lineH) {     // writes text over several lines, centred
    let line = "";
    text.split(" ").forEach(word => {
      const test = line ? line + " " + word : word;
      if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, x, y); line = word; y += lineH; }
      else line = test;
    });
    ctx.fillText(line, x, y);
  }

  // ---------- drawing the card (on a 540 x 960 sheet, scaled up 2x to 1080 x 1920) ----------
  function draw() {
    if (!star || !birth) return;
    const k = kindOf(star.bp_rp);
    const [r, g, b] = k.rgb;
    const col = a => `rgba(${r},${g},${b},${a})`;
    const light = t => `rgb(${Math.round(r + (255 - r) * t)},${Math.round(g + (255 - g) * t)},${Math.round(b + (255 - b) * t)})`;
    const shade = f => `rgb(${Math.round(r * f)},${Math.round(g * f)},${Math.round(b * f)})`;
    const name = star.name.startsWith("Gaia ") ? "Gaia …" + star.id.slice(-6) : star.name;

    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 540, 960);
    spacing(0);

    // background: navy, a glow in the star's colour at the top, a blue Earth glow at the bottom
    ctx.fillStyle = "#070B24"; ctx.fillRect(0, 0, 540, 960);
    let gr = ctx.createRadialGradient(270, 235, 0, 270, 235, 330);
    gr.addColorStop(0, col(.22)); gr.addColorStop(1, col(0));
    ctx.fillStyle = gr; ctx.fillRect(0, 0, 540, 960);
    gr = ctx.createRadialGradient(270, 990, 0, 270, 990, 420);
    gr.addColorStop(0, "rgba(60,130,230,.5)"); gr.addColorStop(1, "rgba(60,130,230,0)");
    ctx.fillStyle = gr; ctx.fillRect(0, 0, 540, 960);

    // tiny background stars
    const rand = rng(hash(star.id));
    for (let i = 0; i < 70; i++) {
      ctx.globalAlpha = 0.25 + rand() * 0.6;
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(rand() * 540, rand() * 960, 0.4 + rand() * 1.1, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // header: candle flame, name of the app, label
    ctx.save();
    ctx.shadowColor = "rgba(255,181,71,.9)"; ctx.shadowBlur = 14; ctx.fillStyle = "#FFB547";
    ctx.beginPath(); ctx.ellipse(40, 38, 4, 7, 0, 0, 6.2832); ctx.fill();
    ctx.restore();
    ctx.textAlign = "left"; ctx.fillStyle = "#F7EFE2";
    ctx.font = 'italic 500 22px "Cormorant Garamond", Georgia, serif';
    ctx.fillText("Birthlight", 54, 45);
    ctx.textAlign = "right"; ctx.fillStyle = "#FFB547";
    ctx.font = '500 11px Inter, sans-serif'; spacing(2);
    ctx.fillText("MY BIRTHDAY STAR", 510, 43);
    spacing(0);

    // orbit rings
    ctx.lineWidth = 1;
    const rings = [[150, 40, .30], [190, 55, .25], [230, 70, .20]];
    rings.forEach(([rx, ry, a]) => {
      ctx.strokeStyle = `rgba(255,200,150,${a})`;
      ctx.beginPath(); ctx.ellipse(270, 235, rx, ry, 0, 0, 6.2832); ctx.stroke();
    });

    // the star: a glow, then a shaded sphere with a bright spot (light from the upper left)
    const glow = ctx.createRadialGradient(270, 235, 70, 270, 235, 240);
    glow.addColorStop(0, col(.6)); glow.addColorStop(1, col(0));
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(270, 235, 240, 0, 6.2832); ctx.fill();
    const orb = ctx.createRadialGradient(240, 205, 6, 270, 235, 100);
    orb.addColorStop(0, light(.75)); orb.addColorStop(.3, light(.1));
    orb.addColorStop(.65, shade(.62)); orb.addColorStop(1, shade(.14));
    ctx.fillStyle = orb;
    ctx.beginPath(); ctx.arc(270, 235, 100, 0, 6.2832); ctx.fill();

    // one small dot per known planet (up to 8), spread over the rings
    const dotColors = ["#C9D6F5", "#E8C9A0", "#A8E0C8", "#B79CFF", "#FFD27A", "#F2A6A0"];
    for (let i = 0; i < Math.min(star.n_planets, 8); i++) {
      const [rx, ry] = rings[i % 3];
      const ang = i * 2.4 + 0.6;
      ctx.save();
      ctx.shadowColor = dotColors[i % 6]; ctx.shadowBlur = 8; ctx.fillStyle = dotColors[i % 6];
      ctx.beginPath(); ctx.arc(270 + rx * Math.cos(ang), 235 + ry * Math.sin(ang), 4, 0, 6.2832); ctx.fill();
      ctx.restore();
    }

    ctx.textAlign = "center"; ctx.fillStyle = "#8E97BD";
    ctx.font = '400 10px Inter, sans-serif';
    ctx.fillText("Artist’s impression, coloured from Gaia data", 270, 343);

    // name (shrinks if it is long), then the plain-language line and description
    let size = 52;
    ctx.fillStyle = "#F7EFE2";
    do { ctx.font = `600 ${size}px "Cormorant Garamond", Georgia, serif`; size -= 2; }
    while (ctx.measureText(name).width > 460 && size > 26);
    ctx.fillText(name, 270, 398);
    ctx.fillStyle = "#FFB547";
    ctx.font = 'italic 500 24px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(k.phrase, 270, 442);
    ctx.fillStyle = "#CFC8DA";
    ctx.font = '400 14px Inter, sans-serif';
    wrap(k.text, 270, 488, 420, 22);

    // the date its light left
    ctx.strokeStyle = "rgba(247,239,226,.25)";
    ctx.beginPath(); ctx.moveTo(40, 548); ctx.lineTo(500, 548); ctx.moveTo(40, 668); ctx.lineTo(500, 668); ctx.stroke();
    ctx.fillStyle = "#CFC8DA"; ctx.font = '500 11px Inter, sans-serif'; spacing(1.5);
    ctx.fillText("THE LIGHT REACHING YOU TONIGHT LEFT ON", 270, 578);
    spacing(0);
    ctx.save();
    ctx.shadowColor = "rgba(255,181,71,.6)"; ctx.shadowBlur = 20; ctx.fillStyle = "#FFB547";
    ctx.font = '600 40px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(longDate(left), 270, 626);
    ctx.restore();
    const days = Math.round((left - birth) / MS_PER_DAY);
    const n = Math.abs(days);
    const span = n <= 60 ? `${n} day${n === 1 ? "" : "s"}` : `about ${Math.round(n / 30.44)} months`;
        const rel = n === 0 ? "the very day you were born" : days > 0 ? `${span} after your birthday (${longDate(birth)})` : `${span} before your birthday (${longDate(birth)})`;
    ctx.fillStyle = "#CFC8DA"; ctx.font = '400 13px Inter, sans-serif';
    ctx.fillText(rel, 270, 652);

    // three facts
    const facts = [[star.distance_ly.toFixed(2), "LIGHT-YEARS"],
                   [String(star.n_planets), star.n_planets === 1 ? "KNOWN PLANET" : "KNOWN PLANETS"],
                   [k.letter, k.label]];
    facts.forEach(([value, label], i) => {
      const x = [116, 270, 424][i];
      ctx.fillStyle = "#F7EFE2"; ctx.font = '500 30px "Cormorant Garamond", Georgia, serif';
      ctx.fillText(value, x, 722);
      ctx.fillStyle = "#CFC8DA"; ctx.font = '500 10px Inter, sans-serif'; spacing(1.5);
      ctx.fillText(label, x, 742); spacing(0);
    });
    ctx.strokeStyle = "rgba(247,239,226,.25)";
    ctx.beginPath(); ctx.moveTo(193, 698); ctx.lineTo(193, 752); ctx.moveTo(347, 698); ctx.lineTo(347, 752); ctx.stroke();

    // you: round photo, name, birthday
    ctx.save();
    ctx.beginPath(); ctx.arc(82, 842, 42, 0, 6.2832); ctx.clip();
    if (photo) {
      const s = Math.min(photo.width, photo.height);
      ctx.drawImage(photo, (photo.width - s) / 2, (photo.height - s) / 2, s, s, 40, 800, 84, 84);
    } else {
      ctx.fillStyle = "rgba(255,255,255,.1)"; ctx.fillRect(40, 800, 84, 84);
      ctx.fillStyle = "#CFC8DA"; ctx.font = '400 11px Inter, sans-serif'; ctx.textAlign = "center";
      ctx.fillText("Your photo", 82, 846);
    }
    ctx.restore();
    ctx.save();
    ctx.shadowColor = "rgba(92,214,255,.7)"; ctx.shadowBlur = 16;
    ctx.strokeStyle = "#5CD6FF"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(82, 842, 42, 0, 6.2832); ctx.stroke();
    ctx.restore();

    const person = document.getElementById("card-name").value.trim();
    ctx.textAlign = "left";
    ctx.fillStyle = person ? "#F7EFE2" : "rgba(247,239,226,.45)";
    ctx.font = '600 24px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(person || "Your name", 140, 838);
    ctx.fillStyle = "#CFC8DA"; ctx.font = '400 12px Inter, sans-serif';
    ctx.fillText("Born " + longDate(birth), 140, 860);

    ctx.textAlign = "center"; ctx.fillStyle = "#9FB4E0"; ctx.font = '400 10px Inter, sans-serif';
    ctx.fillText("Star data: ESA Gaia DR3 · NASA Exoplanet Archive", 270, 938);
  }

  // ---------- opening the page ----------
  function loadFonts() {
    return Promise.all([
      document.fonts.load('600 40px "Cormorant Garamond"'),
      document.fonts.load('italic 500 24px "Cormorant Garamond"'),
      document.fonts.load('500 30px "Cormorant Garamond"'),
      document.fonts.load('400 14px Inter'),
      document.fonts.load('500 11px Inter')
    ]).catch(() => {});
  }

  function openCard() {
    const chip = document.querySelector("#map-chips .chip.active");
    if (!chip || !chosenBirth) return;
    star = allStars.find(s => s.id === chip.dataset.id);
    if (!star) return;
    birth = chosenBirth;
    left = lightLeftDate(star.distance_ly, todayAtMidnight());
    draw();                                   // draw once now, and again when the fonts are ready
    loadFonts().then(draw);
    goTo("card");
  }

  // ---------- the "Make my card" button inside the star panel ----------
  const info = document.getElementById("map-info");
  function addButton() {
    if (!info || info.querySelector("#make-card")) return;
    if (!document.querySelector("#map-chips .chip")) return;       // no stars, no card
    const btn = document.createElement("button");
    btn.className = "btn primary wide";
    btn.id = "make-card";
    btn.textContent = "Make my card";
    info.appendChild(btn);
  }
  if (info) {
    new MutationObserver(addButton).observe(info, { childList: true });
    info.addEventListener("click", e => { if (e.target.id === "make-card") openCard(); });
    addButton();
  }

  // ---------- controls on the card page ----------
  document.getElementById("card-name").addEventListener("input", draw);

  document.getElementById("card-photo").addEventListener("change", e => {
    const file = e.target.files[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => { photo = img; draw(); URL.revokeObjectURL(img.src); };
    img.src = URL.createObjectURL(file);      // read on this device only, nothing is uploaded
  });

  document.getElementById("card-download").addEventListener("click", () => {
    canvas.toBlob(blob => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "birthlight-card.png";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, "image/png");
  });

  const shareBtn = document.getElementById("card-share");
  if (navigator.share && navigator.canShare) shareBtn.hidden = false;   // phones: share straight to apps
  shareBtn.addEventListener("click", () => {
    canvas.toBlob(blob => {
      const file = new File([blob], "birthlight-card.png", { type: "image/png" });
      if (navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: "My Birthlight star" }).catch(() => {});
      }
    }, "image/png");
  });

  // Back: rebuild the map (its animation stops while another page is showing) and reselect the same star.
  document.getElementById("card-back").addEventListener("click", () => {
    const id = star ? star.id : null;
    goTo("map");
    document.getElementById("launch").click();
    if (id) {
      const chip = document.querySelector(`#map-chips .chip[data-id="${id}"]`);
      if (chip) chip.click();
    }
  });
})();
