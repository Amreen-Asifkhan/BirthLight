// app.js - Birthlight: matching logic + page navigation + star background.

const DAYS_PER_YEAR = 365.25;            // one light-year = light travel in this many days
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const START_WINDOW = 0.5;                // first try: +/- 0.5 light-years
const MAX_WINDOW = 2.0;                  // never widen beyond this
const MIN_STARS = 5;                     // widen the window if fewer stars than this
const MAX_STARS = 40;                    // show at most this many stars

let allStars = [];

// ---------- matching logic (same as yesterday) ----------
async function loadStars() {
  const response = await fetch("data/stars.json");
  allStars = await response.json();
  console.log("Loaded", allStars.length, "stars");
}

function todayAtMidnight() {                // read live from the visitor's device
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function parseBirthDate(text) {
  const [y, m, d] = text.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function ageInLightYears(birth, today) {
  return (today - birth) / MS_PER_DAY / DAYS_PER_YEAR;
}

function lightLeftDate(distanceLy, today) {
  return new Date(today.getTime() - distanceLy * DAYS_PER_YEAR * MS_PER_DAY);
}

function formatDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function findBirthStars(ageLy) {
  let usedWindow = START_WINDOW;
  let found = [];
  for (let w = START_WINDOW; w <= MAX_WINDOW; w += 0.25) {
    usedWindow = w;
    found = allStars.filter(s => Math.abs(s.distance_ly - ageLy) <= w);
    if (found.length >= MIN_STARS) break;
  }
  const total = found.length;
  found.sort((a, b) => Math.abs(a.distance_ly - ageLy) - Math.abs(b.distance_ly - ageLy));
  return { stars: found.slice(0, MAX_STARS), window: usedWindow, total: total };
}

// ---------- page navigation ----------
function goTo(name) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  const next = document.getElementById("screen-" + name);
  next.classList.add("active");
  next.scrollTop = 0;
}

// Any element with data-go="date" (etc.) switches to that screen when clicked.
document.querySelectorAll("[data-go]").forEach(el => {
  el.addEventListener("click", () => goTo(el.dataset.go));
});

document.getElementById("how-btn").addEventListener("click", () => {
  document.getElementById("how").scrollIntoView({ behavior: "smooth" });
});

// ---------- starfield background ----------
function makeStars(layerId, count, maxSize) {
  const layer = document.getElementById(layerId);
  for (let i = 0; i < count; i++) {
    const star = document.createElement("div");
    star.className = "star";
    const size = 1 + Math.random() * (maxSize - 1);
    star.style.left = Math.random() * 100 + "%";
    star.style.top = Math.random() * 100 + "%";
    star.style.width = star.style.height = size + "px";
    star.style.animationDelay = Math.random() * 4 + "s";
    star.style.animationDuration = 3 + Math.random() * 4 + "s";
    layer.appendChild(star);
  }
}
makeStars("stars-back", 110, 2);     // small, far away
makeStars("stars-front", 40, 3.2);   // bigger, closer

// Gentle parallax: front stars move more than back stars as the mouse moves.
document.addEventListener("mousemove", e => {
  const x = e.clientX / window.innerWidth - 0.5;
  const y = e.clientY / window.innerHeight - 0.5;
  document.getElementById("stars-back").style.transform = `translate(${x * -12}px, ${y * -12}px)`;
  document.getElementById("stars-front").style.transform = `translate(${x * -30}px, ${y * -30}px)`;
});

loadStars();
// ---------- page 2: birth date input ----------
const dayEl = document.getElementById("d-day");
const monthEl = document.getElementById("d-month");
const yearEl = document.getElementById("d-year");
const errorEl = document.getElementById("date-error");
const ageNum = document.getElementById("age-num");
const ageSub = document.getElementById("age-sub");
const rayYears = document.getElementById("ray-years");
const rayCaption = document.getElementById("ray-caption");
const launchBtn = document.getElementById("launch");

let chosenBirth = null;

// Reads the three boxes and checks that the date is real and sensible.
function readBirth() {
  const d = parseInt(dayEl.value, 10);
  const m = parseInt(monthEl.value, 10);
  const y = parseInt(yearEl.value, 10);
  if (!d || !m || !y || yearEl.value.length < 4) return { ok: false, msg: "" };

  const date = new Date(y, m - 1, d);
  // JavaScript quietly turns 31 February into March, so we check it did not.
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d)
    return { ok: false, msg: "That date does not exist. Please check it." };

  const today = todayAtMidnight();
  if (date > today) return { ok: false, msg: "That date is in the future." };
  if (ageInLightYears(date, today) > 99.5)
    return { ok: false, msg: "Our star list reaches 100 light-years, so we can only use ages up to about 99." };
  return { ok: true, date: date };
}

// Runs every time you type: updates the age card and the light ray.
function updateAge() {
  const r = readBirth();
  errorEl.textContent = r.msg;
  launchBtn.disabled = !r.ok;
  if (!r.ok) {
    chosenBirth = null;
    ageNum.textContent = "--";
    rayYears.textContent = "--";
    ageSub.textContent = "Enter your birth date to see it.";
    return;
  }
  chosenBirth = r.date;
  const today = todayAtMidnight();
  const age = ageInLightYears(r.date, today);
  ageNum.textContent = age.toFixed(2);
  rayYears.textContent = age.toFixed(1);
  ageSub.textContent = "Light that has travelled for as long as you have been alive.";
  rayCaption.textContent = `Light that left a star on ${formatDate(r.date)} is reaching you on ${formatDate(today)}.`;
}

[dayEl, monthEl, yearEl].forEach(el => {
  el.addEventListener("input", updateAge);
  el.addEventListener("change", updateAge);
});

// "Launch the light": find the stars and go to page 3.
launchBtn.addEventListener("click", () => {
  if (!chosenBirth) return;
  const age = ageInLightYears(chosenBirth, todayAtMidnight());
  const result = findBirthStars(age);
  document.getElementById("map-summary").textContent =
    `Your age: ${age.toFixed(2)} light-years. Found ${result.total} stars ` +
    `(window ±${result.window} ly), showing ${result.stars.length}.`;
  goTo("map");
});