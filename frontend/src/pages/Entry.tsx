import Hub from "../discovery/Hub";
import { api, load, type Account } from "../discovery/service";
import { useEffect, useState } from "react";
import { ArrowRight, Eye, EyeOff, FolderPlus } from "lucide-react";
import App from "../App";
import Opening from "./Opening";
import Logo from "../components/layout/Logo";
import { Button } from "../components/common/Controls";
import GoogleSignInButton from "../components/auth/GoogleSignInButton";
import { initializeTheme } from "../components/layout/Navbar";
import { Workspace } from "../workspace";
import "./entry.css";

type Step = "intro" | "login" | "register" | "reset" | "workspace";
function saved() {
  try {
    return (
      sessionStorage.getItem("briefready.workspace") ||
      localStorage.getItem("briefready.workspace") ||
      ""
    );
  } catch {
    return "";
  }
}
export default function Entry() {
  const [active, activate] = useState(saved);
  const [step, go] = useState<Step>("intro");
  const [remember, keep] = useState(false);
  const [visible, show] = useState(false);
  const [error, warn] = useState("");
  const [email, change] = useState("");
  const [name, rename] = useState("");
  const [account, setAccount] = useState<Account>();
  const [notice, tell] = useState(""),
    [code, enter] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    if (!active)
      void load()
        .then(setAccount)
        .catch(() => {});
  }, [active]);
  function move(next: Step) {
    warn("");
    tell("");
    enter("");
    show(false);
    go(next);
    window.scrollTo(0, 0);
  }
  function leave() {
    if (!confirm("Log out and clear this tab’s request, reviews and draft?"))
      return;
    try {
      sessionStorage.removeItem("briefready.workspace");
      localStorage.removeItem("briefready.workspace");
    } catch {
      /* No storage available */
    }
    location.reload();
  }
  if (account) return <Hub initial={account} />;
  if (active)
    return (
      <Workspace.Provider value={{ name: active, leave }}>
        <App />
      </Workspace.Provider>
    );
  if (step === "intro") return <Opening next={() => move("login")} />;
  const register = step === "register",
    reset = step === "reset",
    workspace = step === "workspace";
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if (workspace) {
      const title = String(fields.get("workspace")).trim();
      if (!title) return warn("Enter a workspace name.");
      try {
        (remember ? localStorage : sessionStorage).setItem(
          "briefready.workspace",
          title,
        );
      } catch {
        /* Continue in memory */
      }
      initializeTheme();
      activate(title);
      return;
    }
    if (register && !name.trim()) return warn("Enter your full name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      return warn("Enter a valid email address.");
    const password = String(fields.get("password") || "");
    if ((register || notice) && password.length < 12)
      return warn("Use at least 12 characters.");
    if (!reset && !password) return warn("Enter your password.");
    if (register && password !== fields.get("confirm"))
      return warn("Passwords do not match.");
    if (notice && !code.trim()) return warn("Enter your verification code.");
    if (busy) return;
    wait(true);
    warn("");
    try {
      const result = await api<{ notice?: string }>("auth", {
        action: step,
        email: email.trim(),
        name,
        remember,
        ...(notice || step === "login" ? { password, code: code.trim() } : {}),
      });
      if (result.notice) {
        tell(result.notice);
        return;
      }
      initializeTheme();
      setAccount(await load());
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function handleGoogleCredential(credential: string) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      await api("auth/google", { credential, remember });
      initializeTheme();
      setAccount(await load());
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <main className="entry">
      <div className="identity">
        <Logo />
        <h1>
          Turn information
          <br />
          into <em>understanding.</em>
        </h1>
        <Waves />
      </div>
      <div className="access">
        <form key={step} noValidate onSubmit={submit}>
          <div className="kicker">BriefReady</div>
          <h2>
            {workspace
              ? "Create your workspace"
              : register
                ? "Create an account"
                : reset
                  ? "Forgot password?"
                  : "Welcome back"}
          </h2>
          <p>
            {workspace
              ? "Name a workspace for your client’s brief. Only the name is remembered. Refreshing clears your work."
              : "Access your private freelancer workspace with your email."}
          </p>
          {workspace ? (
            <label>
              Workspace name
              <input
                name="workspace"
                maxLength={60}
                placeholder="e.g. Studio North"
                defaultValue={
                  name.trim() ? name.trim().split(" ")[0] + "’s workspace" : ""
                }
              />
            </label>
          ) : (
            <>
              {register && (
                <label>
                  Full name
                  <input
                    value={name}
                    onChange={(e) => rename(e.target.value)}
                    placeholder="Your full name"
                  />
                </label>
              )}
              <label>
                Email address
                <input
                  type="email"
                  autoComplete="off"
                  value={email}
                  onChange={(e) => change(e.target.value)}
                  placeholder="name@example.com"
                />
              </label>
              {notice && (
                <>
                  <p>{notice}</p>
                  <label>
                    Verification code
                    <input
                      autoComplete="one-time-code"
                      value={code}
                      onChange={(e) => enter(e.target.value)}
                    />
                  </label>
                </>
              )}
              {(!reset || notice) && (
                <>
                  <div>
                    <label htmlFor="password">Password</label>
                    <div className="secret">
                      <input
                        id="password"
                        name="password"
                        type={visible ? "text" : "password"}
                        placeholder={
                          step === "login"
                            ? "Your password"
                            : "At least 12 characters"
                        }
                        autoComplete="off"
                      />
                      <Button
                        variant="quiet"
                        aria-label={visible ? "Hide password" : "Show password"}
                        onClick={() => show(!visible)}
                      >
                        {visible ? <EyeOff /> : <Eye />}
                      </Button>
                    </div>
                  </div>
                  {register && (
                    <label>
                      Confirm password
                      <input
                        name="confirm"
                        type={visible ? "text" : "password"}
                        autoComplete="off"
                      />
                    </label>
                  )}
                  <div className="row">
                    <label className="remember">
                      <input
                        type="checkbox"
                        checked={remember}
                        onChange={(e) => keep(e.target.checked)}
                      />
                      Remember me
                    </label>
                    {step === "login" && (
                      <Button variant="quiet" onClick={() => move("reset")}>
                        Forgot password?
                      </Button>
                    )}
                  </div>
                </>
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <Button disabled={busy} type="submit" variant="primary">
            {workspace ? (
              <>
                <FolderPlus />
                Create Workspace
              </>
            ) : reset ? (
              notice ? (
                "Reset password"
              ) : (
                "Send reset code"
              )
            ) : register ? (
              notice ? (
                "Verify account"
              ) : (
                "Create account"
              )
            ) : (
              "Log in"
            )}
            {!workspace && <ArrowRight />}
          </Button>
          {!reset && !workspace && (
            <>
              <GoogleSignInButton
                disabled={busy}
                onCredential={(credential) =>
                  void handleGoogleCredential(credential)
                }
                onError={warn}
              />
              <Button variant="quiet" onClick={() => move("workspace")}>
                Continue as demo guest
              </Button>
            </>
          )}
          <div className="authLink">
            {step === "login"
              ? "New to BriefReady? "
              : register
                ? "Already have an account? "
                : ""}
            <Button
              variant="quiet"
              onClick={() => move(step === "login" ? "register" : "login")}
            >
              {step === "login"
                ? "Create an account"
                : register
                  ? "Log in"
                  : "Back to login"}
            </Button>
          </div>
        </form>
      </div>
    </main>
  );
}
export function Waves() {
  return (
    <svg
      className="waves"
      aria-hidden="true"
      viewBox="0 0 800 350"
      preserveAspectRatio="none"
    >
      {Array.from({ length: 48 }, (_, i) => (
        <path
          key={i}
          fill="none"
          stroke="currentColor"
          strokeWidth={i % 12 === 0 ? 2 : 0.8}
          opacity={0.15 + i / 90}
          d={`M-5 ${40 + i * 5} C250 ${370 - i * 6} 410 ${-180 + i * 9} 810 ${210 - i * 3}`}
        />
      ))}
    </svg>
  );
}
