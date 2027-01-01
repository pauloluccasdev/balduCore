export function shiftDay(iso: string, days: number) {
  const date = new Date(iso + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export function monday(iso: string) {
  return shiftDay(iso, -((new Date(iso + 'T12:00:00Z').getUTCDay() + 6) % 7));
}
