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
// At each hour, top up projected stock to cover that complete hour and the
// next complete hour. Earlier production and rounding surplus carry forward.
// Holding expiry, batch size and fryer throughput are intentionally ignored.
export function cookingPlan(slots, { openingStock = 0 } = {}) {
  if (!Number.isFinite(openingStock) || openingStock < 0) throw new Error('Opening stock must be a nonnegative number.');
  let stock = openingStock;
  return Array.from({ length: 12 }, (_, i) => {
    const hour = i + 10, start = hour * 60, ready = start + FRY_MINUTES;
    const currentSales = slots.find(slot => slot.hour === hour)?.mean ?? 0;
    const nextSales = slots.find(slot => slot.hour === hour + 1)?.mean ?? 0;
    const horizonDemand = currentSales + nextSales;
    const stockAtStart = stock;
    const netRequired = Math.max(0, horizonDemand - stockAtStart);
    const pieces = Math.max(0, Math.ceil(netRequired - 1e-9));
    const stockAfterCooking = stockAtStart + pieces;
    stock = Math.max(0, stockAfterCooking - currentSales);
    const production = { start, ready, coversFrom: Math.max(SERVICE_START, start),
      coversUntil: Math.min(SERVICE_END, start + 120), expected: horizonDemand, pieces };
    return { hour, start, end: start + 60, mean: currentSales, pieces,
      currentSales, nextSales, horizonDemand, openingStock: stockAtStart,
      netRequired, stockAfterCooking, closingStock: stock, production };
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
