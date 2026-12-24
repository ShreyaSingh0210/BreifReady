import { useEffect, useState } from "react";
import { ArrowRight, ChevronsRight } from "lucide-react";
import Logo from "../components/layout/Logo";

export default function Opening({ next }: { next: () => void }) {
  const [done, finish] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => finish(true);
    media.addEventListener("change", stop);
    const timer = window.setTimeout(stop, 2400);
    return () => {
      clearTimeout(timer);
      media.removeEventListener("change", stop);
    };
  }, []);
  return (
    <main className={done ? "opening ready" : "opening"}>
      <div className="cinema" aria-hidden="true">
        <img src="/panther.png" alt="" fetchPriority="high" />
        <div className="embers">
          {Array.from({ length: 32 }, (_, i) => (
            <i
              key={i}
              style={{
                left: ((i * 37) % 101) + "%",
                top: ((i * 23) % 97) + "%",
                animationDelay: -(i % 9) * 0.27 + "s",
              }}
            />
          ))}
        </div>
      </div>
      {!done && (
        <button className="skip" onClick={() => finish(true)}>
          Skip <ChevronsRight />
        </button>
      )}
      <div className="cta">
        <Logo />
        <p>Turn information into understanding.</p>
        <div>
          {done && (
            <button id="create" className="primary" onClick={next}>
              Create Project Brief <ArrowRight />
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
