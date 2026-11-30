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
export const HOLD_MINUTES = 90;
// Partition expected sales backwards from closing, carrying each batch across
// hour boundaries. Each batch covers at most 24 pieces and 90 minutes of sales.
export function batchSchedule(slots) {
  const batches = []; let end = SERVICE_END;
  while (end > SERVICE_START + 1e-7) {
    const earliest = Math.max(SERVICE_START, end - HOLD_MINUTES);
    let start = earliest, expected = 0;
    for (let i = slots.length - 1; i >= 0; i--) {
      const slot = slots[i], right = Math.min(end, (slot.hour + 1) * 60), left = Math.max(earliest, slot.hour * 60);
      if (right <= left || slot.mean <= 0) continue;
      const available = (right - left) * slot.mean / 60;
      if (expected + available >= BATCH_CAPACITY - 1e-9) {
        start = right - (BATCH_CAPACITY - expected) * 60 / slot.mean;
        expected = BATCH_CAPACITY;
        break;
      }
      expected += available;
    }
    if (expected > 1e-7) batches.push({ start: start - FRY_MINUTES, ready: start,
      expires: start + HOLD_MINUTES, coversUntil: end, expected,
      pieces: Math.ceil(expected - 1e-9) });
    if (batches.length > 2000) throw new Error('Sales volume exceeds this prototype’s batch-planning capacity.');
    end = start;
  }
  batches.reverse();
  // One batch at a time. Earlier readiness is allowed only while the batch
  // remains within its hold limit through the last demand it supplies.
  for (let i = batches.length - 2; i >= 0; i--) {
    const batch = batches[i], next = batches[i + 1];
    if (batch.ready > next.start) {
      batch.ready = next.start;
      batch.start = batch.ready - FRY_MINUTES;
      batch.expires = batch.ready + HOLD_MINUTES;
      if (batch.expires + 1e-7 < batch.coversUntil) throw new Error('This sales profile needs overlapping fryer batches. The prototype plans one 24-piece batch at a time.');
    }
  }
  return batches;
}
export function cookingPlan(slots) {
  const drops = batchSchedule(slots);
  return Array.from({ length: 12 }, (_, i) => {
    const hour = i + 10;
    const hourlyDrops = drops.filter(drop => drop.start >= hour * 60 - 1e-7 && drop.start < (hour + 1) * 60 - 1e-7);
    return { hour, start: hour * 60, end: (hour + 1) * 60,
      mean: slots.find(slot => slot.hour === hour)?.mean ?? 0,
      pieces: hourlyDrops.reduce((sum, drop) => sum + drop.pieces, 0),
      batches: hourlyDrops.map(drop => drop.pieces), drops: hourlyDrops };
  });
}
export function cookingWindow(plan, minute) {
  const before = minute < plan[0].start;
  const complete = minute >= plan.at(-1).end;
  const active = plan.find(slot => minute >= slot.start && minute < slot.end);
  return { before, complete, display: before ? plan[0] : active,
    nextBoundary: before ? plan[0].start : active?.end,
    upcoming: plan.filter(slot => slot.start > minute) };
}
