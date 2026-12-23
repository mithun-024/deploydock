import type { CSSProperties, PointerEvent } from "react";
const point = (u: number, v: number, z: number) =>
  [282 + (u - v) * 7.8, 148 + (u + v) * 3.5 - z].join(",");
const layers = Array.from({ length: 5 }, (_, i) => {
  const z = i * 15,
    edge = 10;
  const mesh = Array.from({ length: 21 }, (_, n) => {
    const k = n - edge;
    return (
      "M" +
      point(k, -edge, z) +
      "L" +
      point(k, edge, z) +
      "M" +
      point(-edge, k, z) +
      "L" +
      point(edge, k, z)
    );
  }).join("");
  return {
    mesh,
    outline: [
      [-10, -10],
      [10, -10],
      [10, 10],
      [-10, 10],
    ]
      .map(([u, v]) => point(u, v, z))
      .join(" "),
    z,
  };
});
const tracks = [
  "M12 181h61l58-33",
  "M38 200h60l51-30",
  "M58 216h64l48-28",
  "M438 88h34l35-20h30",
];
function move(e: PointerEvent<SVGSVGElement>) {
  if (
    e.pointerType !== "mouse" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  const box = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty(
    "--dx",
    ((e.clientX - box.left) / box.width - 0.5) * 8 + "px",
  );
  e.currentTarget.style.setProperty(
    "--dy",
    ((e.clientY - box.top) / box.height - 0.5) * 6 + "px",
  );
}
export function Signal({
  step = 4,
  failed = false,
}: {
  step?: number;
  failed?: boolean;
}) {
  return (
    <svg
      className="signal"
      viewBox="0 0 560 245"
      role="img"
      aria-label="Five-layer deployment route"
      onPointerMove={move}
      onPointerLeave={(e) => {
        e.currentTarget.style.removeProperty("--dx");
        e.currentTarget.style.removeProperty("--dy");
      }}
    >
      <g className="depth">
        {tracks.map((d, i) => (
          <g key={d}>
            <path d={d} className="trace" />
            <path
              d={d}
              pathLength="100"
              className="packet"
              style={{ animationDelay: -i * 1.7 + "s" }}
            />
          </g>
        ))}
        {layers.map(({ mesh, outline, z }, i) => (
          <g
            key={i}
            className={"plane " + (i === step ? "lit" : "")}
            style={
              {
                "--delay": -i * 1.2 + "s",
                "--tone": failed && i === step ? "#e7a899" : undefined,
              } as CSSProperties
            }
          >
            <polygon points={outline} />
            <path className="mesh" d={mesh} />
            {i === step && (
              <path
                className="scan"
                d={"M" + point(-10, -10, z) + "L" + point(10, -10, z)}
              />
            )}
            {[
              [-10, 10],
              [10, 10],
              [10, -10],
            ].map(([u, v]) => (
              <circle
                key={u + "," + v}
                cx={282 + (u - v) * 7.8}
                cy={148 + (u + v) * 3.5 - z}
                r="1.7"
              />
            ))}
          </g>
        ))}
      </g>
    </svg>
  );
}
