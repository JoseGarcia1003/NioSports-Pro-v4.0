/** Local date and time of a competition's zone → ISO instant; without time, null. */
export function zonedInstant(date, time, zone) {
  if (!date || !/^\d{1,2}:\d{2}$/.test(time ?? '')) return null;
  const utc = Date.parse(`${date}T${time.padStart(5, '0')}:00Z`);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(utc).map(p => [p.type, p.value]));
  const shown = Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:00Z`);
  return new Date(utc - (shown - utc)).toISOString();
}
