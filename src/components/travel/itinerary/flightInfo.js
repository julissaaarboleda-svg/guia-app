// Everything a flight card needs, from the item's own fields first and, for
// flights saved from an uploaded confirmation, from the text in its notes
// (e.g. "Confirmation: SNG7KH. Nonstop. Frontier Airlines F91462: depart IAH
// Houston (Intercontinental) 11:52, arrive MIA Miami 15:23. Duration 2h 31m.").

const to24 = (t) => {
  if (!t) return "";
  const m = String(t).trim().match(/^(\d{1,2}):(\d{2})\s*([AaPp][Mm])?$/);
  if (!m) return "";
  let h = Number(m[1]);
  if (m[3]) { const pm = /p/i.test(m[3]); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
  return `${String(h).padStart(2, "0")}:${m[2]}`;
};

const LEG = (word) => new RegExp(`${word}\\w*\\s+([A-Z]{3})\\b\\s*([^\\d(,]*?)\\s*(?:\\([^)]*\\))?\\s*(\\d{1,2}:\\d{2}\\s*(?:[AaPp][Mm])?)`);

export function flightInfo(a) {
  const notes = String(a.notes || "");
  const dep = LEG("depart").exec(notes);
  const arr = LEG("arriv").exec(notes);
  const conf = /confirmation(?:\s*(?:number|code|#|no\.?))?\s*[:#]?\s*([A-Z0-9]{5,8})\b/i.exec(notes) || /\b(?:PNR|record locator|booking (?:code|reference))\s*[:#]?\s*([A-Z0-9]{5,8})\b/i.exec(notes);
  const dur = /duration\s*:?\s*((?:\d+\s*h(?:ours?)?\s*)?(?:\d+\s*m(?:in)?)?)/i.exec(notes);
  const stopsM = /\b(nonstop|non-stop|direct)\b/i.test(notes) ? "Nonstop" : (/(\d)\s+stops?/i.exec(notes) ? `${/(\d)\s+stops?/i.exec(notes)[1]} stop${/(\d)\s+stops?/i.exec(notes)[1] === "1" ? "" : "s"}` : "");
  // "Frontier Airlines F91462" / "Delta DL 1234" / name "Arajet DM5103 / DM6088"
  const al = /([A-Z][A-Za-z]+(?:\s+[A-Z][a-z]+)?(?:\s+Air(?:lines|ways)?)?)\s+([A-Z][A-Z0-9]\s?\d{2,4})\b/.exec(`${a.name || ""} ${notes}`);
  const route = String(a.location || "").split("→").map((s) => s.trim()).filter(Boolean);

  const depCode = a.departure?.airportCode || dep?.[1] || "";
  const arrCode = a.arrival?.airportCode || arr?.[1] || "";
  const depCity = a.departure?.city || (dep?.[2] || "").trim() || route[0] || "";
  const arrCity = a.arrival?.city || (arr?.[2] || "").trim() || a.arrival_city || route[route.length - 1] || "";
  const depTime = to24(a.departure?.time) || to24(a.time) || to24(dep?.[3]);
  const arrTime = to24(a.arrival?.time) || to24(a.arrival_time) || to24(arr?.[3]);
  let flightNumber = a.flightNumber || (al ? al[2].replace(/\s/g, "") : "");
  // "F91462" → "F9 1462". Only when the first two characters are an airline
  // code (they include a letter); a plain number like "547" stays as is.
  flightNumber = String(flightNumber).trim().toUpperCase();
  if (/^([A-Z]{2}|[A-Z]\d|\d[A-Z])\d{1,4}$/.test(flightNumber)) flightNumber = `${flightNumber.slice(0, 2)} ${flightNumber.slice(2)}`;
  const airline = (a.airline || (al ? al[1] : "")).replace(/\s+Airlines?$|\s+Airways$/i, "").trim();
  const duration = (a.duration || dur?.[1] || "").replace(/\s+/g, " ").trim();
  return {
    depCode, arrCode, depCity, arrCity, depTime, arrTime,
    arrDate: a.arrival?.date || (a.arrival_date && a.arrival_date !== a.date ? a.arrival_date : ""),
    airline, flightNumber, confirmation: a.confirmation || conf?.[1] || "", duration, stops: a.stops || stopsM,
    seat: a.seat || (/\bseats?\s*:?\s*(\d{1,2}[A-K])\b/i.exec(notes)?.[1] || ""), terminal: a.terminal || "", gate: a.gate || "",
    // Notes we turned into fields don't need repeating; anything else stays.
    parsed: !!(dep && arr),
  };
}

const mins = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ""); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

export function fmtGap(total) {
  const h = Math.floor(total / 60), m = total % 60;
  return h && m ? `${h}h ${m}m` : h ? `${h}h` : `${m}m`;
}

// When one flight lands where the next one leaves from, the time in between
// is a layover — e.g. { text: "1h 20m layover", city: "Panama City" }.
export function layoverBetween(prev, next) {
  if (!prev || !next) return null;
  const a = flightInfo(prev), b = flightInfo(next);
  const same = (a.arrCode && b.depCode && a.arrCode === b.depCode)
    || (!a.arrCode || !b.depCode) && a.arrCity && b.depCity && a.arrCity.split(",")[0].trim().toLowerCase() === b.depCity.split(",")[0].trim().toLowerCase();
  if (!same) return null;
  const s = mins(a.arrTime), e = mins(b.depTime);
  if (s == null || e == null) return null;
  let gap = e - s;
  if (gap < 0) gap += 24 * 60;
  if (gap <= 0 || gap > 24 * 60) return null;
  return { text: `${fmtGap(gap)} layover`, city: (a.arrCity || b.depCity || "").split(",")[0].trim(), code: a.arrCode || b.depCode };
}
