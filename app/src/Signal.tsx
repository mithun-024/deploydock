export function Signal({ step = 4 }: { step?: number }) {
  const iso = (u: number, v: number, z: number) => [
    280 + (u - v) * 6,
    120 + (u + v) * 2.8 - z,
  ];
  const line = (u: number, v: number, a: number, b: number, z: number) =>
    [iso(u, v, z), iso(a, b, z)].map((p) => p.join(",")).join(" ");
  return (
    <svg
      className="signal"
      viewBox="0 0 540 215"
      aria-label="Layered deployment route"
      role="img"
    >
      {Array.from({ length: 5 }, (_, layer) => {
        const z = layer * 12 - 22;
        return (
          <g
            key={layer}
            stroke={layer === step ? "#77a6ff" : "#395778"}
            fill="none"
            opacity={layer === step ? 1 : 0.68}
          >
            {Array.from({ length: 19 }, (_, i) => (
              <g key={i}>
                <polyline points={line(i - 9, -9, i - 9, 9, z)} />
                <polyline points={line(-9, i - 9, 9, i - 9, z)} />
              </g>
            ))}
            <polygon
              points={[
                [-9, -9],
                [9, -9],
                [9, 9],
                [-9, 9],
              ]
                .map(([u, v]) => iso(u, v, z).join(","))
                .join(" ")}
              strokeWidth="2"
            />
          </g>
        );
      })}
      {[0, 1, 2].map((i) => (
        <g key={i} fill="none" stroke="#6195ef">
          <path d={`M${18 + i * 17} ${160 + i * 8}h65l47 -26h48`} />
          <circle cx={18 + i * 17} cy={160 + i * 8} r="2" />
        </g>
      ))}
      <path d="M388 95h36l50 -29h43" stroke="#658ace" fill="none" />
      <circle cx="517" cy="66" r="3" fill="#84adff" />
    </svg>
  );
}
