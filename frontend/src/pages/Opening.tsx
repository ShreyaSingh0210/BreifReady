import { useEffect, useState } from "react";
import { ArrowRight, ChevronsRight } from "lucide-react";
import Galaxy, { introSeconds } from "./Galaxy";
import Logo from "../components/layout/Logo";

export default function Opening({ next }: { next: () => void }) {
  const [done, finish] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => finish(true);
    media.addEventListener("change", stop);
    const timer = window.setTimeout(stop, introSeconds * 1000);
    return () => {
      clearTimeout(timer);
      media.removeEventListener("change", stop);
    };
  }, []);
  return (
    <main
      style={{ "--duration": introSeconds + "s" } as React.CSSProperties}
      className={done ? "opening ready" : "opening"}
    >
      <Galaxy done={done} />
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
