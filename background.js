const SETTINGS = {
  slotMinutes: 30,
  proposals: 3,
  lookaheadDays: 5,
  workStartHour: 9,
  workEndHour: 18
};

function getAuthToken() {
  return new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive: true }, token => {
      if (chrome.runtime.lastError || !token) reject(chrome.runtime.lastError);
      else resolve(token);
    });
  });
}

async function queryFreeBusy(token, timeMinISO, timeMaxISO) {
  const url = "https://www.googleapis.com/calendar/v3/freeBusy";
  const body = {
    timeMin: timeMinISO,
    timeMax: timeMaxISO,
    items: [{ id: "primary" }]
  };

  const r = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  const data = await r.json();
  return data.calendars.primary?.busy || [];
}

// ✅ NOUVEAU : ignore les créneaux déjà passés dans la journée
function listValidSlots(busyArr, fromDate, toDate) {
  const slots = [];
  const slotMs = SETTINGS.slotMinutes * 60 * 1000;

  const now = new Date();
  now.setMinutes(now.getMinutes() + 10); // ✅ petit buffer de 10min

  const sortedBusy = busyArr.map(b => ({
    start: new Date(b.start),
    end: new Date(b.end)
  })).sort((a, b) => a.start - b.start);

  for (let d = new Date(fromDate); d <= toDate && slots.length < SETTINGS.proposals; d.setDate(d.getDate() + 1)) {

    const startDay = new Date(d);
    startDay.setHours(SETTINGS.workStartHour, 0, 0, 0);

    const endDay = new Date(d);
    endDay.setHours(SETTINGS.workEndHour, 0, 0, 0);

    // ✅ Si on est sur le jour actuel, on démarre après maintenant
    let cursor = new Date(Math.max(startDay.getTime(), now.getTime()));

    const busyToday = sortedBusy.filter(p => p.end > startDay && p.start < endDay);

    const merged = [];
    busyToday.forEach(p => {
      if (!merged.length) merged.push({ ...p });
      else {
        const last = merged.at(-1);
        if (p.start <= last.end) last.end = new Date(Math.max(last.end, p.end));
        else merged.push({ ...p });
      }
    });

    for (let i = 0; i <= merged.length && slots.length < SETTINGS.proposals; i++) {
      const next = merged[i] || { start: endDay, end: endDay };

      while (
        cursor.getTime() + slotMs <= next.start.getTime() &&
        cursor.getTime() + slotMs <= endDay.getTime() &&
        slots.length < SETTINGS.proposals
      ) {
        slots.push(new Date(cursor));
        cursor = new Date(cursor.getTime() + slotMs);
      }

      cursor = new Date(Math.max(cursor.getTime(), next.end.getTime()));
    }
  }

  return slots;
}

function formatSlot(slot) {
  const opts = {
    weekday: "long",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  };
  return slot.toLocaleString("fr-FR", opts);
}

async function getSlots() {
  const now = new Date();
  const fromDate = new Date(now.setHours(0, 0, 0, 0));
  const toDate = new Date();
  toDate.setDate(toDate.getDate() + SETTINGS.lookaheadDays);

  const token = await getAuthToken();
  const busy = await queryFreeBusy(token, fromDate.toISOString(), toDate.toISOString());
  const freeSlots = listValidSlots(busy, fromDate, toDate);

  return freeSlots.slice(0, SETTINGS.proposals).map(formatSlot);
}

// ==========================
// Listener
// ==========================
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === "fetchSlots") {
    getSlots().then(slots => {
      sendResponse({ ok: true, slots });
    }).catch(err => {
      sendResponse({ ok: false, error: String(err) });
    });
    return true;
  }
});

// ✅ Garde l'action d'auth existante
chrome.action.onClicked.addListener(async () => {
  const token = await chrome.identity.getAuthToken({ interactive: true });

  if (chrome.runtime.lastError) {
    console.error(chrome.runtime.lastError.message);
    return;
  }

  chrome.storage.local.set({ token });
});