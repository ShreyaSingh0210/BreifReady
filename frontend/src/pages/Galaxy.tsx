import { useLayoutEffect, useRef } from "react";

const orbitSeconds = 3.65;
const gatherSeconds = 1.55;
const stagger = 0.048;
const slideStart = orbitSeconds + gatherSeconds + 11 * stagger + 0.14;
export const introSeconds = slideStart + 1.38;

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
  return x * x * x * (x * (x * 6 - 15) + 10);
};

function Paper({ i }: { i: number }) {
  const color = ["#427db5", "#c04851", "#46659f"][i % 3];
  return (
    <div className="orbitPaper">
      <svg width="0" height="0" style={{ position: "absolute" }}>
        <defs>
          <g id={`print-${i}`}>
            <rect width="200" height="264" fill="#fff5dc" />
            <rect
              width="200"
              height="264"
              fill="url(#paperGrain)"
              opacity=".095"
            />
            <path fill="#192b40" d="M18 20h14v4H18zm0 7h10v4H18z" />
            <circle cx="32" cy="29" r="2" fill="#e0123f" />
            <text
              x="40"
              y="29"
              fontSize="8"
              letterSpacing="1.3"
              fontWeight="700"
            >
              BRIEFREADY
            </text>
            <path stroke="#bcb6a8" d="M18 41H182M18 230H182" />
            <text
              x="17"
              y="70"
              fontSize="23"
              fontWeight="700"
              letterSpacing="-.8"
            >
              {titles[i]}
            </text>
            <path stroke={color} strokeWidth="3" d="M18 81h32" />
            <text fontFamily="Georgia,serif" fontSize="6.5" fill="#434753">
              {[
                "This document outlines the goals, audience and",
                "creative direction for the project. Each decision",
                "connects the original request with the proposed",
                "scope, deliverables and production timeline.",
              ].map((line, k) => (
                <tspan key={line} x="18" y={98 + k * 9}>
                  {line}
                </tspan>
              ))}
            </text>
            <text x="18" y="142" fontSize="5" letterSpacing="1.2">
              PROJECT OVERVIEW
            </text>
            <rect
              x="18"
              y="148"
              width="164"
              height="64"
              rx="4"
              fill="#e8e4d9"
            />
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
            <path
              d="M172 0L200 28H172Z"
              fill="#443621"
              opacity=".16"
              transform="translate(-1 2)"
            />
            <path d="M172 0L200 28H172Z" fill="url(#foldLight)" />
          </g>
        </defs>
      </svg>
      {Array.from({ length: 8 }, (_, k) => (
        <div className="paperBand" key={k}>
          <svg viewBox={`0 ${k * 33} 200 34`} preserveAspectRatio="none">
            <use href={`#print-${i}`} />
          </svg>
        </div>
      ))}
    </div>
  );
}

export default function Galaxy({ done }: { done: boolean }) {
  const scene = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = scene.current!;
    const pages = Array.from(el.querySelectorAll<HTMLElement>(".orbitPaper"));
    const bands = pages.map((page) =>
      Array.from(page.querySelectorAll<HTMLElement>(".paperBand")),
    );
    const sky = el.querySelector<HTMLElement>(".starfield")!;
    let frame = 0,
      w = el.clientWidth,
      h = el.clientHeight;
    const start = performance.now();
    function draw(now: number) {
      const t = done ? introSeconds : (now - start) / 1000;
      const slide = smooth((t - slideStart) / 1.26);
      const portrait = h >= w;
      const x = portrait ? 0 : w * 0.225 * slide;
      const y = portrait ? -h * 0.207 * slide : 0;
      sky.style.transform =
        "translate(-50%,-50%) translate(" + x + "px," + y + "px)";
      const size = portrait
        ? Math.min(w * 0.39, h * 0.26)
        : Math.min(w * 0.18, h * 0.39);
      pages.forEach((page, i) => {
        const j = i - (pages.length - 1);
        const gather = smooth((t - orbitSeconds - i * stagger) / gatherSeconds);
        const orbit = 1 - gather;
        const theta = (i * Math.PI) / 6 + 1.75 * t + 0.08 * t * t;
        const depth = Math.sin(theta);
        const r =
          (0.78 + (0.22 * (i % 3)) / 2) * (1 + 0.28 * (1 - smooth(t / 0.68)));
        const dx = Math.cos(theta) * w * 0.416 * r;
        const dy = depth * h * 0.35 * r - dx * 0.12 * Math.min(1, h / w);
        const fan = j * 0.19;
        const px = x + dx * orbit + fan * size * 0.095 * gather;
        const py = y + dy * orbit - j * size * 0.006 * gather;
        const phase = Math.min(
          1,
          t / (orbitSeconds + gatherSeconds + i * stagger),
        );
        const spin =
          (i % 2 ? 1 : -1) *
          360 *
          (phase + Math.sin(phase * Math.PI) / Math.PI);
        const twist =
          spin +
          (Math.sin(theta + i) * 24 + Math.cos(theta) * 12) * orbit +
          (7 + fan * 11) * gather;
        const yaw =
          orbit * (Math.cos(theta) * 58 + Math.sin(i + t * 2) * 13) -
          9 * gather;
        const pitch = orbit * Math.sin(theta * 2 + i) * 35 + 3 * gather;
        const scale = (0.42 + 0.185 * depth + 0.035 * (i % 2)) * orbit + gather;
        page.style.zIndex = String(
          Math.round(100 * (1 + depth) * orbit + gather * (220 + i)),
        );
        page.style.transform = `translate(-50%,-50%) translate3d(${px}px,${py}px,0) perspective(850px) rotateZ(${twist}deg) rotateY(${yaw}deg) rotateX(${pitch}deg) scale3d(${(size * scale) / 200},${(size * scale) / 200},${(size * scale) / 200})`;
        // Join the short planes edge to edge, preserving the physical length of the sheet.
        const bend = orbit * (0.36 + 0.24 * Math.sin(theta * 2 + i)) + 0.045;
        const wave = orbit * 0.22 * Math.cos(t * 4 + i);
        let height = -132,
          z = 0;
        bands[i].forEach((strip, k) => {
          const v = (k - 3.5) / 3.5;
          const angle = bend * v + wave * Math.cos(v * Math.PI);
          strip.style.transform = `translate3d(0,${132 + height}px,${z}px) rotateX(${angle}rad)`;

          height += 33 * Math.cos(angle);
          z += 33 * Math.sin(angle);
        });
        page.style.setProperty(
          "--shade",
          String(0.05 + (0.28 * orbit * (1 - depth)) / 2),
        );
        page.style.setProperty("--light", 110 - twist + yaw + "deg");
      });
      if (t < introSeconds) frame = requestAnimationFrame(draw);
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
      <svg width="0" height="0" style={{ position: "absolute" }}>
        <defs>
          <linearGradient id="foldLight" x1="0" x2="1" y1="1" y2="0">
            <stop stopColor="#fffcf0" />
            <stop offset="1" stopColor="#b09d78" />
          </linearGradient>
          <filter id="fibers">
            <feTurbulence
              type="fractalNoise"
              baseFrequency=".77"
              numOctaves="3"
              stitchTiles="stitch"
            />
          </filter>
          <pattern
            id="paperGrain"
            width="64"
            height="64"
            patternUnits="userSpaceOnUse"
          >
            <rect width="64" height="64" filter="url(#fibers)" />
          </pattern>
        </defs>
      </svg>
      <div className="starfield">
        <div className="dust" />
      </div>
      {titles.map((title, i) => (
        <Paper key={title} i={i} />
      ))}
    </div>
  );
}
