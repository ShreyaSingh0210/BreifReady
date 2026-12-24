import { useLayoutEffect, useRef } from "react";

const titles = [
  "Research",
  "Timeline",
  "Objectives",
  "Design",
  "Audience",
  "Budget",
  "Strategy",
  "Milestones",
  "Insights",
  "Scope",
  "Notes",
  "Project Brief",
];
const smooth = (n: number) => {
  const x = Math.min(1, Math.max(0, n));
  return x * x * (3 - 2 * x);
};

function Paper({ i }: { i: number }) {
  const color = ["#427db5", "#c04851", "#46659f"][i % 3];
  return (
    <div className="orbitPaper">
      <svg viewBox="0 0 200 264">
        <path fill="#192b40" d="M18 20h14v4H18zm0 7h10v4H18z" />
        <circle cx="32" cy="29" r="2" fill="#e0123f" />
        <text x="40" y="29" fontSize="8" letterSpacing="1.3" fontWeight="700">
          BRIEFREADY
        </text>
        <path stroke="#bcb6a8" d="M18 41H182M18 230H182" />
        <text x="17" y="70" fontSize="23" fontWeight="700" letterSpacing="-.8">
          {titles[i]}
        </text>
        <path stroke={color} strokeWidth="3" d="M18 81h32" />
        {[147, 163, 126, 151, 94].map((w, j) => (
          <rect
            key={j}
            x="18"
            y={97 + j * 8}
            width={w}
            height="3"
            rx="1"
            fill="#8f9190"
          />
        ))}
        <rect x="18" y="148" width="164" height="64" rx="4" fill="#e8e4d9" />
        {i % 3 === 0 ? (
          <>
            <circle
              cx="56"
              cy="180"
              r="20"
              stroke="#b4c8d8"
              strokeWidth="11"
              fill="none"
            />
            <circle
              cx="56"
              cy="180"
              r="20"
              stroke={color}
              strokeWidth="11"
              strokeDasharray="81 130"
              fill="none"
            />
            <path
              stroke="#586a7d"
              strokeWidth="4"
              d="M99 170h66m-66 11h50m-50 11h58"
            />
          </>
        ) : i % 3 === 1 ? (
          [18, 27, 24, 34, 30, 46, 40, 51].map((h, k) => (
            <rect
              key={k}
              x={30 + k * 18}
              y={205 - h}
              width="11"
              height={h}
              rx="2"
              fill={k === 7 ? color : "#526d86"}
            />
          ))
        ) : (
          <>
            <path
              d="M26 196L56 177L88 185L121 162L144 172L174 156V205H26Z"
              fill="#b2cfdf"
            />
            <path
              d="M26 196L56 177L88 185L121 162L144 172L174 156"
              stroke={color}
              strokeWidth="3"
              fill="none"
            />
          </>
        )}
        <path stroke="#6e7f90" strokeWidth="3" d="M18 244h43" />
        <text x="166" y="247" fontSize="10">
          {" "}
          {String(i + 1).padStart(2, "0")}
        </text>
      </svg>
    </div>
  );
}

export default function Galaxy({ done }: { done: boolean }) {
  const scene = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = scene.current!;
    const pages = Array.from(el.querySelectorAll<HTMLElement>(".orbitPaper"));
    const sky = el.querySelector<HTMLElement>(".starfield")!;
    let frame = 0,
      w = el.clientWidth,
      h = el.clientHeight;
    const start = performance.now();
    function draw(now: number) {
      const t = done ? 5 : (now - start) / 1000;
      const slide = smooth((t - 3.08) / 1.02);
      const portrait = h >= w;
      const x = portrait ? 0 : w * 0.225 * slide;
      const y = portrait ? -h * 0.207 * slide : 0;
      sky.style.transform =
        "translate(-50%,-50%) translate(" + x + "px," + y + "px)";
      const size = portrait
        ? Math.min(w * 0.39, h * 0.26)
        : Math.min(w * 0.18, h * 0.39);
      pages.forEach((page, i) => {
        const j = i - 11;
        const gather = smooth((t - 1.55 - i * 0.044) / 1.04);
        const orbit = 1 - gather;
        const theta = (i * Math.PI) / 6 + 1.98 * t + 0.21 * t * t;
        const depth = Math.sin(theta);
        const r =
          (0.78 + (0.22 * (i % 3)) / 2) * (1 + 0.28 * (1 - smooth(t / 0.68)));
        const dx = Math.cos(theta) * w * 0.416 * r;
        const dy = depth * h * 0.35 * r - dx * 0.12 * Math.min(1, h / w);
        const fan = j % 3;
        const px = x + dx * orbit + fan * size * 0.095 * gather;
        const py = y + dy * orbit - j * size * 0.006 * gather;
        const spin =
          (i % 2 ? 1 : -1) *
          360 *
          (1 - Math.pow(1 - Math.min(1, t / (2.59 + i * 0.044)), 1.5));
        const twist =
          spin +
          (Math.sin(theta + i) * 32 + Math.cos(theta) * 21) * orbit +
          (6 + fan * 10) * gather;
        const scale = (0.28 + 0.14 * depth + 0.06 * (i % 2)) * orbit + gather;
        page.style.zIndex = String(
          Math.round((depth + 1) * 100 * orbit + gather * (220 + i)),
        );
        page.style.transform =
          "translate(-50%,-50%) translate3d(" +
          px +
          "px," +
          py +
          "px,0) perspective(850px) rotateZ(" +
          twist +
          "deg) rotateY(" +
          (orbit * Math.cos(theta) * 53 - 8 * gather) +
          "deg) rotateX(" +
          orbit * Math.sin(theta * 2) * 32 +
          "deg) scale(" +
          (size * scale) / 200 +
          ")";
      });
      if (t < 4.15) frame = requestAnimationFrame(draw);
    }
    const observer = new ResizeObserver(() => {
      w = el.clientWidth;
      h = el.clientHeight;
      cancelAnimationFrame(frame);
      draw(performance.now());
    });
    observer.observe(el);
    draw(start);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [done]);
  return (
    <div className="cinema" ref={scene} aria-hidden="true">
      <div className="starfield">
        <div className="dust" />
      </div>
      {titles.map((title, i) => (
        <Paper key={title} i={i} />
      ))}
    </div>
  );
}
