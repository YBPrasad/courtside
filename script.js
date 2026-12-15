// ---- Configuration -------------------------------------------------------
const CURRENCY = "$";
const OPEN_HOUR = 6;   // 6 AM
const CLOSE_HOUR = 22; // 10 PM
const STORAGE_KEY = "courtside-bookings";

const SPORTS = [
  { id: "badminton",   name: "Badminton",    icon: "🏸", rate: 12, courts: 4, desc: "Wooden floor, pro nets" },
  { id: "futsal",      name: "Futsal",       icon: "⚽", rate: 40, courts: 2, desc: "5-a-side, synthetic turf" },
  { id: "tabletennis", name: "Table Tennis", icon: "🏓", rate: 8,  courts: 6, desc: "Tournament-grade tables" },
  { id: "basketball",  name: "Basketball",   icon: "🏀", rate: 35, courts: 1, desc: "Full-size indoor court" },
  { id: "squash",      name: "Squash",       icon: "🎾", rate: 15, courts: 3, desc: "Glass-back courts" },
];

// ---- State ----------------------------------------------------------------
const state = { startHour: null };
const $ = (id) => document.getElementById(id);

// ---- Storage helpers (fail safely, e.g. in private mode) ----------------
function loadBookings() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch { return []; }
}
function saveBookings(list) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch { /* ignore */ }
}

// ---- Formatting -----------------------------------------------------------
const fmtHour = (h) => {
  const suffix = h >= 12 ? "PM" : "AM";
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr}:00 ${suffix}`;
};
const fmtDate = (iso) =>
  new Date(iso + "T00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const todayISO = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};
const getSport = () => SPORTS.find((s) => s.id === $("sport").value);

// ---- Simulated availability ----------------------------------------------
// Deterministic "pre-booked" slots so the demo looks realistic,
// plus any bookings the user has made in this browser.
function isBooked(sportId, court, date, hour) {
  const seed = `${sportId}|${court}|${date}|${hour}`;
  let hash = 0;
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  if (hash % 4 === 0) return true;

  return loadBookings().some(
    (b) => b.sport === sportId && b.court === court && b.date === date &&
           hour >= b.start && hour < b.start + b.duration
  );
}

function isPast(date, hour) {
  if (date !== todayISO()) return false;
  return hour <= new Date().getHours();
}

// ---- Rendering ------------------------------------------------------------
function renderSportCards() {
  $("sportsGrid").innerHTML = SPORTS.map((s) => `
    <div class="sport-card" data-sport="${s.id}" tabindex="0">
      <div class="icon">${s.icon}</div>
      <h3>${s.name}</h3>
      <p>${s.desc}</p>
      <p>${s.courts} court${s.courts > 1 ? "s" : ""}</p>
      <div class="price">${CURRENCY}${s.rate} / hour</div>
    </div>`).join("");

  $("sportsGrid").querySelectorAll(".sport-card").forEach((card) => {
    const pick = () => {
      $("sport").value = card.dataset.sport;
      onSportChange();
      $("booking").scrollIntoView();
    };
    card.addEventListener("click", pick);
    card.addEventListener("keydown", (e) => { if (e.key === "Enter") pick(); });
  });
}

function renderSportOptions() {
  $("sport").innerHTML = SPORTS.map((s) => `<option value="${s.id}">${s.icon} ${s.name}</option>`).join("");
}

function renderCourtOptions() {
  const sport = getSport();
  $("court").innerHTML = Array.from({ length: sport.courts }, (_, i) =>
    `<option value="${i + 1}">Court ${i + 1}</option>`).join("");
}

function renderSlots() {
  const sport = getSport();
  const court = $("court").value;
  const date = $("date").value;
  const duration = Number($("duration").value);

  // Drop the selection if it no longer fits
  if (state.startHour !== null && !rangeIsFree(state.startHour, duration)) state.startHour = null;

  const html = [];
  for (let h = OPEN_HOUR; h < CLOSE_HOUR; h++) {
    const unavailable = isBooked(sport.id, court, date, h) || isPast(date, h);
    const selected = h === state.startHour;
    const inRange = state.startHour !== null && h > state.startHour && h < state.startHour + duration;
    html.push(`<button type="button" class="slot${selected ? " selected" : ""}${inRange ? " in-range" : ""}"
      data-hour="${h}" ${unavailable ? "disabled" : ""}>${fmtHour(h).replace(":00", "")}</button>`);
  }
  $("slots").innerHTML = html.join("");
  updateSummary();
}

function rangeIsFree(start, duration) {
  const sport = getSport();
  const court = $("court").value;
  const date = $("date").value;
  if (start + duration > CLOSE_HOUR) return false;
  for (let h = start; h < start + duration; h++) {
    if (isBooked(sport.id, court, date, h) || isPast(date, h)) return false;
  }
  return true;
}

function updateSummary() {
  const sport = getSport();
  const duration = Number($("duration").value);
  $("sumSport").textContent = `${sport.icon} ${sport.name}`;
  $("sumCourt").textContent = `Court ${$("court").value}`;
  $("sumDate").textContent = $("date").value ? fmtDate($("date").value) : "–";
  $("sumTime").textContent = state.startHour !== null
    ? `${fmtHour(state.startHour)} – ${fmtHour(state.startHour + duration)}` : "Pick a slot";
  $("sumRate").textContent = `${CURRENCY}${sport.rate} × ${duration} hr`;
  $("sumTotal").textContent = state.startHour !== null ? `${CURRENCY}${sport.rate * duration}` : "–";
}

function renderBookingList() {
  const list = loadBookings().sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  if (!list.length) {
    $("bookingList").innerHTML = `<div class="empty">No bookings yet. Pick a sport above to get started.</div>`;
    return;
  }
  $("bookingList").innerHTML = list.map((b) => {
    const sport = SPORTS.find((s) => s.id === b.sport);
    return `
      <div class="booking-item">
        <div>
          <strong>${sport.icon} ${sport.name}, Court ${b.court}</strong>
          <span>${fmtDate(b.date)} · ${fmtHour(b.start)} – ${fmtHour(b.start + b.duration)} · ${CURRENCY}${b.total} · Ref ${b.ref}</span>
        </div>
        <button class="btn btn-small btn-outline" data-cancel="${b.ref}">Cancel</button>
      </div>`;
  }).join("");
}

function showToast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => t.classList.remove("show"), 3500);
}

// ---- Event handlers -------------------------------------------------------
function onSportChange() {
  renderCourtOptions();
  state.startHour = null;
  renderSlots();
}

$("sport").addEventListener("change", onSportChange);
$("court").addEventListener("change", () => { state.startHour = null; renderSlots(); });
$("date").addEventListener("change", () => { state.startHour = null; renderSlots(); });
$("duration").addEventListener("change", renderSlots);

$("slots").addEventListener("click", (e) => {
  const btn = e.target.closest(".slot");
  if (!btn || btn.disabled) return;
  const hour = Number(btn.dataset.hour);
  const duration = Number($("duration").value);
  if (!rangeIsFree(hour, duration)) {
    $("formError").textContent = `That slot doesn't have ${duration} free hour${duration > 1 ? "s" : ""} in a row. Try another time or shorter duration.`;
    return;
  }
  $("formError").textContent = "";
  state.startHour = hour;
  renderSlots();
});

$("bookingForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("name").value.trim();
  const phone = $("phone").value.trim();
  const email = $("email").value.trim();

  let error = "";
  if (!$("date").value) error = "Please choose a date.";
  else if (state.startHour === null) error = "Please pick a start time.";
  else if (!name) error = "Please enter your name.";
  else if (!/^[+\d][\d\s-]{6,}$/.test(phone)) error = "Please enter a valid phone number.";
  else if (email && !$("email").checkValidity()) error = "Please enter a valid email address.";
  $("formError").textContent = error;
  if (error) return;

  const sport = getSport();
  const duration = Number($("duration").value);
  const booking = {
    ref: "CS" + Date.now().toString(36).toUpperCase().slice(-6),
    sport: sport.id,
    court: $("court").value,
    date: $("date").value,
    start: state.startHour,
    duration,
    total: sport.rate * duration,
    name, phone, email,
  };

  const list = loadBookings();
  list.push(booking);
  saveBookings(list);

  showToast(`Booked! ${sport.name} on ${fmtDate(booking.date)} at ${fmtHour(booking.start)}. Ref ${booking.ref}`);
  state.startHour = null;
  renderSlots();
  renderBookingList();
});

$("bookingList").addEventListener("click", (e) => {
  const ref = e.target.dataset.cancel;
  if (!ref || !confirm("Cancel this booking?")) return;
  saveBookings(loadBookings().filter((b) => b.ref !== ref));
  renderBookingList();
  renderSlots();
  showToast("Booking cancelled.");
});

// ---- Init -----------------------------------------------------------------
$("date").min = todayISO();
$("date").value = todayISO();
renderSportCards();
renderSportOptions();
renderCourtOptions();
renderSlots();
renderBookingList();
