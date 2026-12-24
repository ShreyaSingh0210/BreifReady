import { useState } from "react";
import Logo from "../components/layout/Logo";
import { api, describe, type Form } from "./service";
import {
  CakeSlice,
  Utensils,
  Shirt,
  GraduationCap,
  House,
  Camera,
  Building2,
  HeartPulse,
  Scissors,
  Store,
} from "lucide-react";
const industries: Record<string, [typeof Store, string, string, string]> = {
  Bakery: [CakeSlice, "Flavours", "Custom orders", "Order a cake"],
  Restaurant: [Utensils, "Menu", "Our kitchen", "Plan a visit"],
  Fashion: [Shirt, "Collections", "Size guide", "Shop the edit"],
  Education: [GraduationCap, "Courses", "Admissions", "Find a course"],
  "Real estate": [House, "Properties", "Agents", "View listings"],
  Photography: [Camera, "Galleries", "About", "View portfolio"],
  Architecture: [Building2, "Projects", "Practice", "Explore projects"],
  Healthcare: [HeartPulse, "Services", "Team", "Contact the clinic"],
  Salon: [Scissors, "Treatments", "Stylists", "Explore services"],
  "General business": [Store, "Services", "About", "Get in touch"],
};
export function Concepts({
  form,
  choices,
  change,
}: {
  form: Form;
  choices: Record<string, string>;
  change?: (v: Record<string, string>) => void;
}) {
  const [large, expand] = useState(""),
    [hide, skip] = useState<string[]>([]);
  const [Icon, first, second, cta] =
    industries[form.industry] || industries["General business"];
  return (
    <>
      <div className="concepts">
        {form.styles
          .filter((s) => !hide.includes(s))
          .map((style) => (
            <div key={style} className={large === style ? "enlarged" : ""}>
              <button
                className={"mock " + style}
                onClick={() => expand(large === style ? "" : style)}
                aria-label={"Enlarge " + style}
                aria-pressed={large === style}
              >
                <span>
                  {form.client}　 ·　 {first}　 {second}
                </span>
                <strong>{form.product}</strong>
                <div className="motif">
                  <i />
                  <i>
                    <Icon aria-hidden="true" />
                  </i>
                  <i />
                </div>
                <span>{cta} →</span>
              </button>
              <h3>{style}</h3>
              <p>
                {
                  [
                    "Serif · spacious gallery · warm neutrals",
                    "Compact grid · bold sans · citrus",
                    "Large type · direct inquiry · dark",
                  ][["Editorial", "Catalogue", "Studio"].indexOf(style)]
                }
              </p>
              {change && (
                <div className="actions">
                  {["Favourite", "Palette", "Typography", "Layout"].map(
                    (key) => (
                      <button
                        key={key}
                        aria-pressed={choices[key] === style}
                        onClick={() => {
                          const next = { ...choices };
                          if (next[key] === style) delete next[key];
                          else next[key] = style;
                          change(next);
                        }}
                      >
                        {choices[key] === style ? "✓ " : ""}
                        {key}
                      </button>
                    ),
                  )}
                  <button
                    onClick={() => {
                      skip([...hide, style]);
                      change(
                        Object.fromEntries(
                          Object.entries(choices).filter(
                            ([, v]) => v !== style,
                          ),
                        ),
                      );
                    }}
                  >
                    Dislike
                  </button>
                </div>
              )}
            </div>
          ))}
      </div>
      {hide.length > 0 && (
        <button onClick={() => skip([])}>Restore hidden designs</button>
      )}
    </>
  );
}
export default function Portal({ token }: { token: string }) {
  const [form, set] = useState<Form>(),
    [grant, authorize] = useState(""),
    [notice, show] = useState(""),
    [error, warn] = useState(""),
    [code, enter] = useState(""),
    [busy, wait] = useState(false);
  const [answers, answer] = useState<Record<string, string>>({}),
    [choices, select] = useState<Record<string, string>>({}),
    [feedback, write] = useState(""),
    [round, go] = useState(0),
    [done, finish] = useState(false);
  const qs =
    form?.questions.filter((q) => !q.when || answers.gate === "Yes") || [];
  const initial = qs
    .filter((q) => !q.when)
    .sort((a, b) => Number(b.id === "gate") - Number(a.id === "gate"));
  const groups = [];
  const count = Math.ceil(initial.length / 5);
  for (let i = 0; i < count; i++) {
    groups.push(
      initial.slice(
        Math.ceil((i * initial.length) / count),
        Math.ceil(((i + 1) * initial.length) / count),
      ),
    );
  }
  const conditional = qs.filter((q) => q.when);
  if (conditional.length) groups.splice(1, 0, conditional);
  const rounds = groups.length;
  const current = groups[round] || [];
  const body = {
    turns: qs.map((q) => ({
      id: q.id,
      question: q.label,
      answer: answers[q.id],
    })),
    choices,
    feedback,
  };
  async function send(action: string) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      const result = await api<{
        notice: string;
        form: Form;
        grant: string;
        received: boolean;
      }>("client", {
        action,
        token,
        code,
        grant,
        ...(action === "submit"
          ? {
              answers: Object.fromEntries(qs.map((q) => [q.id, answers[q.id]])),
              choices,
              feedback,
            }
          : {}),
      });
      if (action === "challenge") show(result.notice);
      if (action === "verify") {
        set(result.form);
        authorize(result.grant);
        enter("");
      }
      if (result.received) {
        finish(true);
        authorize("");
        answer({});
        select({});
        write("");
      }
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <main className="hub">
      <Logo />
      <section className="panel">
        {done ? (
          <h2>Your answers were delivered.</h2>
        ) : !form ? (
          <>
            <h1>Private invitation</h1>
            <p>
              Verify the email address the freelancer invited to see the
              project.
            </p>
            <button disabled={busy} onClick={() => send("challenge")}>
              {notice ? "Request a new code" : "Send verification code"}
            </button>
            {notice && (
              <>
                <p>{notice}</p>
                <label>
                  Verification code
                  <input value={code} onChange={(e) => enter(e.target.value)} />
                </label>
                <button
                  className="primary"
                  disabled={busy || !code}
                  onClick={() => send("verify")}
                >
                  Verify
                </button>
              </>
            )}
          </>
        ) : (
          <>
            <h2>{form.title}</h2>
            <p>{form.intro}</p>
            <p>
              {form.strict
                ? "Manual handoff. Your answers stay in this tab until you copy them."
                : form.days
                  ? "The freelancer can revisit your answers for " +
                    form.days +
                    " days."
                  : "History off. Encrypted delivery expires after collection or 24 hours, whichever comes first."}{" "}
              {form.designs &&
                "Selected design attributes are also saved for 30 days."}{" "}
              Skip confidential details. The freelancer may review answers using
              AI.
            </p>
            {round < rounds ? (
              <>
                <h3>
                  Round {round + 1} of {rounds}
                </h3>
                {current.map((q) => (
                  <div key={q.id}>
                    <label>
                      {q.label}
                      <input
                        maxLength={300}
                        value={answers[q.id] || ""}
                        onChange={(e) =>
                          answer({ ...answers, [q.id]: e.target.value })
                        }
                      />
                    </label>
                    <div className="actions">
                      {[...q.options, "Not sure", "Not applicable", "Skip"].map(
                        (v) => (
                          <button
                            key={v}
                            aria-pressed={answers[q.id] === v}
                            onClick={() => answer({ ...answers, [q.id]: v })}
                          >
                            {v}
                          </button>
                        ),
                      )}
                    </div>
                  </div>
                ))}
              </>
            ) : round === rounds ? (
              <>
                <h3>Compare visual directions</h3>
                <p>
                  Choose individual details across examples, or leave them open.
                  Click a preview to enlarge it.
                </p>
                <Concepts
                  form={{
                    ...form,
                    styles: [...form.styles].sort(
                      (a, b) =>
                        Number(b === answers.branding) -
                        Number(a === answers.branding),
                    ),
                  }}
                  choices={choices}
                  change={select}
                />
                <label>
                  Other requirements or design feedback
                  <textarea
                    maxLength={300}
                    value={feedback}
                    onChange={(e) => write(e.target.value)}
                  />
                </label>
              </>
            ) : (
              <>
                <h3>Review your answers</h3>
                <pre>{describe(body)}</pre>
              </>
            )}
            <div className="actions">
              {round > 0 && (
                <button disabled={busy} onClick={() => go(round - 1)}>
                  Back
                </button>
              )}
              {round <= rounds ? (
                <button
                  className="primary"
                  disabled={current.some((q) => !answers[q.id]?.trim())}
                  onClick={() => {
                    go(round + 1);
                    window.scrollTo(0, 0);
                  }}
                >
                  Continue
                </button>
              ) : form.strict ? (
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(describe(body));
                      show("Copied. Send directly to your freelancer.");
                    } catch {
                      warn("Select your answers and copy manually.");
                    }
                  }}
                >
                  Copy for manual delivery
                </button>
              ) : (
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() => send("submit")}
                >
                  Submit answers
                </button>
              )}
            </div>
            {form.strict && round > rounds && (
              <p>
                {notice.startsWith("Copied")
                  ? notice
                  : "No response will be uploaded."}
              </p>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
    </main>
  );
}
