export const todayISO = () => new Date().toISOString().slice(0, 10);

export const addDaysISO = (days, base = new Date()) => {
  const date = new Date(base);
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
};

export function monthSeries(months = 6, base = new Date()) {
  const result = [];
  for (let index = months - 1; index >= 0; index -= 1) {
    const date = new Date(base.getFullYear(), base.getMonth() - index, 1);
    result.push({
      key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
      label: date.toLocaleString('en-US', { month: 'short', year: '2-digit' }),
    });
  }
  return result;
}
