export type SeriesPoint = { label: string; value: number };
const colors = [
  'var(--accent)',
  'var(--chart-cadence)',
  'var(--success)',
  'var(--warning)',
];
export function Distribution({
  items,
  label,
  variant,
}: {
  items: SeriesPoint[];
  label: string;
  variant: 'bars' | 'donut';
}) {
  const data = items.filter((p) => Number.isFinite(p.value) && p.value >= 0);
  const total = data.reduce((sum, p) => sum + p.value, 0);
  const max = Math.max(1, ...data.map((p) => p.value));
  let offset = 0;
  const stops: string[] = [];
  for (const [i, p] of data.entries()) {
    const start = offset;
    offset += total ? (p.value / total) * 100 : 0;
    stops.push(colors[i % colors.length] + ' ' + start + '% ' + offset + '%');
  }
  return (
    <figure aria-label={label} className="glass-distribution">
      <figcaption>{label}</figcaption>
      {variant === 'donut' && total > 0 && (
        <div
          aria-hidden
          className="glass-donut"
          style={{ backgroundImage: 'conic-gradient(' + stops.join(',') + ')' }}
        />
      )}
      <ul>
        {data.map((p, i) => (
          <li key={p.label}>
            <span>{p.label}</span>
            <strong>{p.value}</strong>
            {variant === 'bars' && (
              <meter aria-label={p.label} min={0} max={max} value={p.value} />
            )}
            {variant === 'donut' && (
              <i
                aria-hidden
                style={{ backgroundColor: colors[i % colors.length] }}
              />
            )}
          </li>
        ))}
      </ul>
    </figure>
  );
}
