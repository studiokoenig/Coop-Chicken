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
export const BATCH_CAPACITY = 24;
export function batchSizes(pieces) {
  const batches = [];
  for (let remaining = pieces; remaining > 0; remaining -= BATCH_CAPACITY) {
    batches.push(Math.min(BATCH_CAPACITY, remaining));
  }
  return batches;
}
export function cookingPlan(slots) {
  return slots.map(slot => ({
    ...slot,
    start: slot.hour * 60 - FRY_MINUTES,
    end: (slot.hour + 1) * 60 - FRY_MINUTES,
    pieces: target(slot.mean),
    batches: batchSizes(target(slot.mean))
  }));
}
export function cookingWindow(plan, minute) {
  const before = minute < plan[0].start;
  const complete = minute >= plan.at(-1).end;
  const active = plan.find(slot => minute >= slot.start && minute < slot.end);
  return { before, complete, display: before ? plan[0] : active,
    nextBoundary: before ? plan[0].start : active?.end,
    upcoming: plan.filter(slot => slot.start > minute) };
}
