import { useEffect, useRef } from "react";

// Terrain drawing from deploydock-reference.html, with an owned canvas lifecycle.
export function Terrain({ paused }: { paused: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current!;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    let frame = 0,
      last = -100;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    function draw(t: number) {
      if (!ctx || !c.isConnected) return;
      if (t - last < 45) return;
      last = t;
      const w = c.clientWidth,
        h = c.clientHeight,
        d = Math.min(2, devicePixelRatio);
      if (!w || !h) return;
      if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) {
        c.width = Math.round(w * d);
        c.height = Math.round(h * d);
      }
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const glow = ctx.createRadialGradient(
        0.75 * w,
        0.52 * h,
        0,
        0.75 * w,
        0.52 * h,
        w * 0.45,
      );
      glow.addColorStop(0, "#18439c66");
      glow.addColorStop(1, "#07112800");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
      const time = t / 2600;
      for (let j = 0; j < 84; j++) {
        const z = j / 84;
        ctx.beginPath();
        for (let i = 0; i <= Math.ceil(w / 4); i++) {
          const u = 0.17 + (i * 0.84) / Math.ceil(w / 4),
            x = u * w;
          const a = u + 0.066 * Math.sin(z * 5 + time * 0.35);
          const peak =
            Math.exp(-(((a - 0.737) * 8) ** 2)) *
            Math.exp(-(((z - 0.42) * 2.9) ** 2));
          const rise =
            Math.exp(-(((a - 0.98) * 9) ** 2)) *
            Math.exp(-(((z - 0.62) * 3) ** 2));
          const y =
            h *
            (0.45 +
              z * 0.61 -
              0.51 * peak -
              0.32 * rise +
              0.058 * Math.cos(15 * u + z * 6 + time * 0.42) +
              0.024 * Math.sin(u * 33 - z * 9 + time) +
              0.013 * Math.cos(55 * u + z * 12));
          ctx.lineTo(x, y);
        }
        ctx.strokeStyle =
          "rgba(61,131,255," + (0.25 + 0.55 * Math.sin(z * 3)) + ")";
        ctx.lineWidth = 0.75;
        ctx.stroke();
        ctx.setLineDash([0.2, 4]);
        ctx.lineCap = "round";
        ctx.strokeStyle =
          "rgba(164,212,255," +
          (0.4 + 0.52 * Math.cos(z * 4 - time) ** 8) +
          ")";
        ctx.lineWidth = 1.45;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    function tick(t: number) {
      draw(t);
      if (!paused && !reduced.matches) frame = requestAnimationFrame(tick);
    }
    function restart() {
      cancelAnimationFrame(frame);
      last = -100;
      tick(performance.now());
    }
    const size = new ResizeObserver(restart);
    size.observe(c);
    reduced.addEventListener("change", restart);
    restart();
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      reduced.removeEventListener("change", restart);
    };
  }, [paused]);
  return <canvas aria-hidden="true" ref={canvas} />;
}
