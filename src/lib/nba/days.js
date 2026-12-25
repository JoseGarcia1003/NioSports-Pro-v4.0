// Calendar days in a time zone. NBA days are New York days. Pure.
export function dateKey(value, timezone) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value));
  return ['year', 'month', 'day'].map(key => parts.find(p => p.type === key).value).join('-');
}
/** [today, tomorrow] as YYYY-MM-DD. */
export function calendarDays(now, timezone) {
  const today = dateKey(now, timezone);
  return [today, new Date(Date.parse(`${today}T12:00:00Z`) + 86400000).toISOString().slice(0, 10)];
}
