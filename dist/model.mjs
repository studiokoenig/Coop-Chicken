export const SERVICE_START = 11 * 60;
export const SERVICE_END = 22 * 60;
export function weekday(date) { return new Date(`${date}T12:00:00Z`).getUTCDay(); }
export function profile(data, location, date) { return data.locations[location][weekday(date)]; }
export function target(mean) { return Math.ceil(mean); }
export function forecast(slots, fromMinute, duration = 90) {
  const end = fromMinute + duration;
  const parts = slots.map(slot => {
    const minutes = Math.max(0, Math.min(end, (slot.hour + 1) * 60) - Math.max(fromMinute, slot.hour * 60));
    return { ...slot, minutes, pieces: slot.mean * minutes / 60 };
  }).filter(slot => slot.minutes > 0);
  return { parts, total: Math.ceil(parts.reduce((sum, slot) => sum + slot.pieces, 0)) };
}
export function restaurantNow(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23' }).formatToParts(now).map(p => [p.type,p.value]));
  return { date:`${p.year}-${p.month}-${p.day}`, minute:Number(p.hour)*60+Number(p.minute)+Number(p.second)/60 };
}

export const FRY_MINUTES = 12;
export const HOLD_MINUTES = 90;
// Production starts on the hour and is ready 12 minutes later. Each hour
// supplies the demand after earlier stock expires, up to this lot's expiry.
// Batch size and fryer throughput are intentionally outside this model.
export function cookingPlan(slots) {
  let coveredUntil = SERVICE_START;
  return Array.from({ length: 12 }, (_, i) => {
    const hour = i + 10, start = hour * 60, ready = start + FRY_MINUTES;
    const expires = ready + HOLD_MINUTES;
    const coversFrom = Math.max(SERVICE_START, coveredUntil);
    const coversUntil = Math.min(SERVICE_END, expires);
    const expected = coversUntil > coversFrom
      ? forecast(slots, coversFrom, coversUntil - coversFrom).parts.reduce((sum, part) => sum + part.pieces, 0) : 0;
    const pieces = Math.ceil(expected - 1e-9);
    coveredUntil = Math.max(coveredUntil, coversUntil);
    const production = { start, ready, expires, coversFrom, coversUntil, expected, pieces };
    return { hour, start, end: start + 60,
      mean: slots.find(slot => slot.hour === hour)?.mean ?? 0,
      pieces, production };
  });
}
export function batchSchedule(slots) {
  return cookingPlan(slots).filter(slot => slot.pieces > 0).map(slot => slot.production);
}
export function cookingWindow(plan, minute) {
  const before = minute < plan[0].start;
  const complete = minute >= plan.at(-1).end;
  const active = plan.find(slot => minute >= slot.start && minute < slot.end);
  return { before, complete, display: before ? plan[0] : active,
    nextBoundary: before ? plan[0].start : active?.end,
    upcoming: plan.filter(slot => slot.start > minute) };
}
