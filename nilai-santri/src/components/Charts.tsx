import type { ReactNode } from 'react';

export function BarChart({
  data,
  height = 180,
  color = '#12a37a',
  empty = 'Belum ada data',
}: {
  data: { label: string; value: number }[];
  height?: number;
  color?: string;
  empty?: string;
}) {
  if (!data.length || data.every((d) => d.value === 0)) {
    return <div className="chart-empty">{empty}</div>;
  }
  const max = Math.max(...data.map((d) => d.value), 1);
  const width = 100;
  const barW = width / data.length;
  const gap = barW * 0.28;
  const bw = barW - gap;
  return (
    <svg viewBox={`0 0 ${width} ${height + 26}`} className="chart-bar" role="img" aria-label="Grafik batang">
      {data.map((d, i) => {
        const h = (d.value / max) * height;
        const x = i * barW + gap / 2;
        const y = height - h;
        return (
          <g key={i}>
            <rect x={x} y={y} width={bw} height={h} rx={3} fill={color} opacity={0.85} />
            <text x={x + bw / 2} y={height + 14} textAnchor="middle" fontSize={8} fill="#6b7a75" fontWeight={600}>
              {d.label}
            </text>
            {d.value > 0 && (
              <text x={x + bw / 2} y={y - 3} textAnchor="middle" fontSize={8} fill="#0f1f1a" fontWeight={700}>
                {Math.round(d.value)}
              </text>
            )}
          </g>
        );
      })}
      <line x1={0} y1={height} x2={width} y2={height} stroke="#e6eeea" strokeWidth={1} />
    </svg>
  );
}

export function DonutChart({
  segments,
  size = 150,
  thickness = 26,
  centerLabel,
  centerValue,
}: {
  segments: { label: string; value: number; color: string }[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerValue?: ReactNode;
}) {
  const total = segments.reduce((a, s) => a + s.value, 0);
  if (total === 0) {
    return <div className="chart-empty">Belum ada data</div>;
  }
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const cx = size / 2;
  const cy = size / 2;
  return (
    <div className="donut-wrap">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Grafik donat">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#eef3f0" strokeWidth={thickness} />
        {segments.map((s, i) => {
          const len = (s.value / total) * c;
          const dash = `${len} ${c - len}`;
          const el = (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={thickness}
              strokeDasharray={dash}
              strokeDashoffset={-offset}
              transform={`rotate(-90 ${cx} ${cy})`}
              strokeLinecap="butt"
            />
          );
          offset += len;
          return el;
        })}
        {centerValue !== undefined && (
          <text x={cx} y={cy - 2} textAnchor="middle" fontSize={16} fontWeight={800} fill="#0f1f1a">
            {centerValue}
          </text>
        )}
        {centerLabel && (
          <text x={cx} y={cy + 14} textAnchor="middle" fontSize={9} fill="#6b7a75" fontWeight={600}>
            {centerLabel}
          </text>
        )}
      </svg>
      <div className="donut-legend">
        {segments.map((s, i) => (
          <div key={i} className="donut-legend-item">
            <span className="donut-dot" style={{ background: s.color }} />
            <span className="donut-label">{s.label}</span>
            <span className="donut-val">{s.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
