// ==========================
// Configuration
// ==========================
const SETTINGS = {
  slotMinutes: 30,
  proposals: 3,
  lookaheadDays: 5,
  workStartHour: 9,
  workEndHour: 18
};

// ==========================
// Auth
// ==========================
async function getAuthToken() {
  return new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive: true }, token => {
      if (chrome.runtime.lastError || !token) {
        console.error("[Auth Error]", chrome.runtime.lastError?.message);
        reject(new Error("Échec d’authentification Google"));
      } else {
        console.log("[Auth Token OK]");
        resolve(token);
      }
    });
  });
}

// ✅ On récupère l’ID du bon calendrier
async function getPrimaryCalendarId(token) {
  const resp = await fetch(
    "https://www.googleapis.com/calendar/v3/users/me/calendarList",
    { headers: { Authorization: `Bearer ${token}` } }
  );

  const data = await resp.json();
  console.log("[Calendars]", data);

  if (!data.items?.length) {
    throw new Error("Aucun calendrier détecté dans ce compte");
  }

  const primary = data.items.find(c => c.primary) || data.items[0];

  console.log("[Primary Calendar ID]", primary.id);
  return primary.id;
}

// ==========================
// API Google Calendar FreeBusy
// ==========================
async function queryFreeBusy(token, calId, fromISO, toISO) {
  const resp = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      timeMin: fromISO,
      timeMax: toISO,
      items: [{ id: calId }]
    })
  });

  const data = await resp.json();
  console.log("[FreeBusy]", data);

  if (!data.calendars?.[calId]) {
    throw new Error("Impossible de lire le calendrier choisi");
  }

  return data.calendars[calId].busy || [];
}

// ==========================
// Génération des créneaux libres
// ==========================
function listValidSlots(busyArr, fromDate, toDate) {
  const slots = [];
  const slotMs = SETTINGS.slotMinutes * 60000;

  const now = new Date();
  now.setMinutes(now.getMinutes() + 10); // évite les créneaux trop proches

  const sortedBusy = busyArr
    .map(b => ({ start: new Date(b.start), end: new Date(b.end) }))
    .sort((a, b) => a.start - b.start);

  for (let d = new Date(fromDate); d <= toDate; d.setDate(d.getDate() + 1)) {
    const startDay = new Date(d);
    startDay.setHours(SETTINGS.workStartHour, 0, 0, 0);

    const endDay = new Date(d);
    endDay.setHours(SETTINGS.workEndHour, 0, 0, 0);

    let cursor = new Date(Math.max(startDay, now));

    const busyToday = sortedBusy.filter(p => p.end > startDay && p.start < endDay);
    let merged = [];

    for (const p of busyToday) {
      if (!merged.length || p.start > merged.at(-1).end) merged.push({ ...p });
      else merged.at(-1).end = new Date(Math.max(merged.at(-1).end, p.end));
    }

    for (let i = 0; i <= merged.length && slots.length < SETTINGS.proposals; i++) {
      const next = merged[i] || endDay;

      while (cursor.getTime() + slotMs <= next.start?.getTime?.() &&
             cursor.getTime() + slotMs <= endDay.getTime()) {
        slots.push(new Date(cursor));
        if (slots.length >= SETTINGS.proposals) break;
        cursor = new Date(cursor.getTime() + slotMs);
      }

      cursor = new Date(Math.max(cursor, next.end || next));
    }
  }
  return slots;
}

// Format affichage
function formatSlot(slot) {
  return slot.toLocaleString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}

// ==========================
// Procédure principale
// ==========================
async function getSlots() {
  try {
    const now = new Date();
    const fromDate = new Date(now.setHours(0, 0, 0, 0));
    const toDate = new Date();
    toDate.setDate(toDate.getDate() + SETTINGS.lookaheadDays);

    const token = await getAuthToken();
    const calId = await getPrimaryCalendarId(token);
    const busy = await queryFreeBusy(token, calId, fromDate.toISOString(), toDate.toISOString());

    const freeSlots = listValidSlots(busy, fromDate, toDate)
      .slice(0, SETTINGS.proposals)
      .map(formatSlot);

    console.log("[Free Slots]", freeSlots);

    return freeSlots;
  } catch (e) {
    console.error("[getSlots Error]", e);
    throw e;
  }
}

// ==========================
// Messages extension
// ==========================
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === "fetchSlots") {
    getSlots()
      .then(slots => sendResponse({ ok: true, slots }))
      .catch(err => sendResponse({ ok: false, error: err.message }));
    return true;
  }
});