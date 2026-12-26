// Biểu đồ nhỏ vẽ bằng SVG, không cần thư viện. Chỉ để minh hoạ số liệu đã có chữ đi kèm.

export function Ring({ value, total, size = 44, color = "var(--accent)" }: { value: number; total: number; size?: number; color?: string }) {
  const radius = (size - 6) / 2;
  const length = 2 * Math.PI * radius;
  const ratio = total > 0 ? Math.min(1, value / total) : 0;
  return (
    <svg className="ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--rule)" strokeWidth="5" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={`${ratio * length} ${length}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}

export function MiniBars({ values, color = "var(--accent)", height = 32 }: { values: number[]; color?: string; height?: number }) {
  const max = Math.max(1, ...values);
  const width = Math.max(values.length * 10, 10);
  return (
    <svg className="mini-bars" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {values.map((value, index) => {
        const h = Math.max(3, (value / max) * height);
        return <rect key={index} x={index * 10 + 1} y={height - h} width="6" height={h} rx="2" fill={color} opacity={0.35 + 0.65 * (value / max)} />;
      })}
    </svg>
  );
}

export function Donut({
  parts,
  size = 120,
  label,
  sub,
}: {
  parts: { value: number; color: string }[];
  size?: number;
  label: string;
  sub: string;
}) {
  const radius = size / 2 - 10;
  const length = 2 * Math.PI * radius;
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  let offset = 0;
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--rule)" strokeWidth="14" />
        {total > 0 &&
          parts.map((part, index) => {
            const dash = (part.value / total) * length;
            const circle = (
              <circle
                key={index}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={part.color}
                strokeWidth="14"
                strokeDasharray={`${dash} ${length - dash}`}
                strokeDashoffset={-offset}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            );
            offset += dash;
            return circle;
          })}
      </svg>
      <span className="donut-label">
        <b>{label}</b>
        <small>{sub}</small>
      </span>
    </div>
  );
}
