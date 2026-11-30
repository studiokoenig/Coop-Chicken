import { weekday, cookingPlan } from './model.mjs';
export const REQUIRED_COLUMNS = ['date', 'location', 'hour', 'fried_chicken_pieces_sold'];
export const SALES_HOURS = Array.from({ length: 11 }, (_, i) => i + 11);
export function parseCSV(text) {
  text = text.replace(/^\uFEFF/, '');
  const rows = []; let row = [], field = '', quoted = false, afterQuote = false;
  const finish = () => { row.push(field); if (row.some(value => value.trim())) rows.push(row); row = []; field = ''; afterQuote = false; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else { quoted = false; afterQuote = true; } }
      else field += c;
    } else if (c === ',') { row.push(field); field = ''; afterQuote = false; }
    else if (c === '\r' || c === '\n') { if (c === '\r' && text[i + 1] === '\n') i++; finish(); }
    else if (afterQuote) { if (!/[ \t]/.test(c)) throw new Error('Invalid CSV: unexpected text after a quoted value.'); }
    else if (c === '"') { if (field.length) throw new Error('Invalid CSV: quote inside an unquoted value.'); quoted = true; }
    else field += c;
  }
  if (quoted) throw new Error('Invalid CSV: an opening quote has no closing quote.');
  if (field || row.length || afterQuote) finish();
  return rows;
}
export function buildModel(text) {
  if (text.length > 10 * 1024 * 1024) throw new Error('Choose a CSV smaller than 10 MB.');
  const rows = parseCSV(text);
  if (rows.length < 2) throw new Error('The CSV needs a header and at least one complete day of sales.');
  const headers = rows[0].map(value => value.trim());
  if (new Set(headers).size !== headers.length) throw new Error('The CSV contains duplicate column names.');
  const missing = REQUIRED_COLUMNS.filter(name => !headers.includes(name));
  if (missing.length) throw new Error(`Missing columns: ${missing.join(', ')}. Use the Toast hourly chicken sales format shown below.`);
  const index = Object.fromEntries(REQUIRED_COLUMNS.map(name => [name, headers.indexOf(name)]));
  const days = new Map(); let start = '9999-99-99', end = '';
  rows.slice(1).forEach((values, i) => {
    const rowNum = i + 2;
    if (values.length !== headers.length) throw new Error(`Row ${rowNum}: column count does not match the header.`);
    const date = values[index.date].trim(), location = values[index.location].trim(), hourText = values[index.hour].trim(), quantity = values[index.fried_chicken_pieces_sold].trim();
    const parsedDate = new Date(`${date}T12:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) throw new Error(`Row ${rowNum}: date must be a real date in YYYY-MM-DD format.`);
    if (!location || location.length > 120 || /[\u0000-\u001f]/.test(location)) throw new Error(`Row ${rowNum}: enter a location name of 1–120 characters.`);
    if (!/^(?:1[1-9]|2[01]):00$/.test(hourText)) throw new Error(`Row ${rowNum}: hour must be an hourly slot from 11:00 through 21:00.`);
    if (!/^\d+$/.test(quantity) || Number(quantity) > 1000000) throw new Error(`Row ${rowNum}: pieces sold must be a whole number from 0 to 1,000,000.`);
    const hour = Number(hourText.slice(0, 2)), key = JSON.stringify([location, date]);
    if (!days.has(key)) days.set(key, { location, date, hours: new Map() });
    const day = days.get(key);
    if (day.hours.has(hour)) throw new Error(`Row ${rowNum}: duplicate ${location} / ${date} / ${hourText}. Keep one total per location, date and hour.`);
    day.hours.set(hour, Number(quantity)); start = date < start ? date : start; end = date > end ? date : end;
  });
  const groups = new Map();
  for (const day of days.values()) {
    const missingHours = SALES_HOURS.filter(hour => !day.hours.has(hour));
    if (missingHours.length) throw new Error(`${day.location}, ${day.date}: missing ${missingHours.map(h => `${h}:00`).join(', ')}. Include all hours from 11:00–21:00, with 0 for hours with no sales.`);
    if (!groups.has(day.location)) groups.set(day.location, new Map());
    const location = groups.get(day.location), dow = weekday(day.date);
    if (!location.has(dow)) location.set(dow, []);
    location.get(dow).push(day);
  }
  const locations = Object.create(null);
  for (const [name, weekdays] of groups) {
    locations[name] = Object.create(null);
    for (const [dow, days] of weekdays) locations[name][dow] = SALES_HOURS.map(hour => ({ hour, samples: days.length, mean: days.reduce((sum, day) => sum + day.hours.get(hour), 0) / days.length }));
  }
  for (const profiles of Object.values(locations)) for (const slots of Object.values(profiles)) cookingPlan(slots);
  return { start, end, observations: rows.length - 1, timezone: 'America/New_York', hours: SALES_HOURS, locations };
}
