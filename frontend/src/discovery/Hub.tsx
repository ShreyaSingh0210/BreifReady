import { Library, Rail, Download } from "./Library";
import { Link2, MessagesSquare, NotebookPen } from "lucide-react";
import { health } from "../services/api";
import { useState } from "react";
import { Workspace } from "../workspace";
import { useProject } from "../store/projectStore";
import Navbar from "../components/layout/Navbar";
import HomePage from "../pages/HomePage";
import CopyButton from "../components/brief/CopyButton";
import { Concepts } from "./Portal";
import {
  api,
  load,
  describe,
  type Account,
  type Form,
  type Item,
  type Conversation,
} from "./service";

const date = (value: number) => new Date(value * 1000).toLocaleString();
export default function Hub({ initial }: { initial: Account }) {
  const [me, set] = useState(initial),
    [page, go] = useState(initial.workspace ? "My Projects" : "Settings"),
    [id, pick] = useState(""),
    [note, say] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [link, share] = useState(""),
    [preview, show] = useState<Form>(),
    [section, selectSection] = useState("");
  const [business, edit] = useState(""),
    [design, style] = useState(""),
    [temp, collect] = useState<Conversation>(),
    [privateReply, restrict] = useState(false);
  const [version, revision] = useState(0);
  const current = me.projects.find((p) => p.id === id);
  const state = useProject();
  function navigate(next: string) {
    go(next);
    warn("");
    say("");
    share("");
    show(undefined);

    window.scrollTo(0, 0);
  }
  function open(p: Item) {
    if (useProject.getState().busy) {
      warn("Finish the current action before switching projects.");
      return;
    }
    if (p.id !== id || p.version !== version) {
      if (id && !confirm("Switch projects and discard unsaved work?")) return;
      useProject.setState(
        {
          ...useProject.getInitialState(),
          text: p.snapshot?.text ?? p.text,
          project: p.snapshot?.project,
          draft: p.snapshot?.draft,
        },
        true,
      );
      revision(p.version);
      if (p.snapshot?.project)
        void health()
          .then((server) => useProject.setState({ server }))
          .catch(() => warn("Could not connect to analysis service."));
      pick(p.id);
      edit(p.snapshot?.business || "");
      style(p.snapshot?.design || "");
      collect(undefined);
      restrict(false);
    }
    selectSection(
      page === "Conversations"
        ? "chat"
        : ["Design References", "Project Briefs"].includes(page)
          ? "notes"
          : "",
    );
    if (page === "Project Briefs" && useProject.getState().draft)
      useProject.setState({ showBrief: true });
    navigate("Project");
  }
  async function run(action: string, values: Record<string, unknown> = {}) {
    if (busy) return;
    wait(true);
    warn("");
    say("");
    try {
      if (action === "load") {
        set(await load());
        say("Updated");
        return;
      }
      const result = await api<
        { token: string; id: string } & Conversation & Form
      >("workspace", { action, id, ...values });
      if (["logout", "deleteAccount"].includes(action)) {
        sessionStorage.removeItem("briefready.workspace");
        localStorage.removeItem("briefready.workspace");
        location.reload();
        return;
      }
      if (action === "preview") {
        show(result);
        return;
      }
      if (action === "invite") {
        share(location.origin + "/#invite=" + result.token);
        say("Copy the link now. Previous links have been revoked.");
      }
      if (action === "collect") {
        collect(result);
        restrict(true);
      }
      if (["clear", "remove", "delete", "forgetDesigns"].includes(action)) {
        pick("");
        collect(undefined);
        useProject.setState(useProject.getInitialState(), true);
        navigate("My Projects");
      }
      const fresh = await load();
      set(fresh);
      if (action === "create")
        open(fresh.projects.find((p) => p.id === result.id)!);
      if (action === "save") revision(version + 1);
      if (action === "profile") navigate("My Projects");
      if (["save", "profile", "revoke"].includes(action))
        say("Saved on server");
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function leave() {
    if (confirm("Log out and discard unsaved work?")) void run("logout");
  }
  function save() {
    const { project, draft } = useProject.getState();
    if (
      privateReply ||
      (!me.days && project?.sources.some((s) => s.type === "reply"))
    ) {
      warn(
        "Temporary replies cannot be saved in a project. Copy the reviewed outputs instead.",
      );
      return;
    }
    if (!me.briefs) {
      warn("Enable brief storage in Settings to save your progress.");
      return;
    }
    void run("save", {
      version,
      snapshot: {
        text: state.text,
        business,
        design: me.designs ? design : "",
        project,
        draft,
      },
    });
  }
  function chat(c: Conversation) {
    return (
      <section className="panel thread">
        <h3>Client response</h3>
        {c.turns.map((t) => (
          <div key={t.id}>
            <small>Question · {t.question}</small>
            <p>Client · {t.answer}</p>
          </div>
        ))}
        <p>
          {Object.entries(c.choices)
            .map(([k, v]) => k + " · " + v)
            .join(", ")}{" "}
          {c.feedback}
        </p>
        <div className="actions">
          <CopyButton label="Copy answers" text={describe(c)} />
          <Download name="answers" content={describe(c)} />
          <button
            onClick={() => {
              edit([business, describe(c)].filter(Boolean).join("\n\n"));
              selectSection("notes");
            }}
          >
            Add answers to business draft
          </button>
          <button
            onClick={() => {
              if (!state.draft) {
                warn("Generate a brief from the original request first.");
                return;
              }
              if (state.reply || state.preview) {
                warn("Finish the pending review first.");
                return;
              }
              if (state.replyText && !confirm("Replace the unsent reply?"))
                return;
              useProject.setState({ showBrief: true, replyText: describe(c) });
              document.querySelector(".hub")?.scrollIntoView();
              say(
                "Review the pasted answers below before matching. Demo mode requires explicit Q IDs.",
              );
            }}
          >
            Review in brief
          </button>
          <button
            onClick={() => {
              selectSection("notes");
              style(
                design +
                  "\nClient choices\n" +
                  Object.entries(c.choices)
                    .map(([k, v]) => k + " · " + v)
                    .join("\n") +
                  "\n" +
                  c.feedback,
              );
            }}
          >
            Add choices to design draft
          </button>
        </div>
      </section>
    );
  }
  return (
    <Workspace.Provider
      value={{ name: me.workspace || "Workspace setup", leave }}
    >
      <Navbar />
      <div className={me.workspace ? "desk" : "setupDesk"}>
        {me.workspace && (
          <Rail
            me={me}
            current={current}
            page={page}
            navigate={navigate}
            refresh={() => void run("load")}
            busy={busy}
          />
        )}
        <main className="hub">
          {busy && <p role="status">Working…</p>}
          {note && <p role="status">{note}</p>}
          {error && <p role="alert">{error}</p>}
          {page === "Settings" ? (
            <form
              className="panel"
              onSubmit={(e) => {
                e.preventDefault();
                const v = new FormData(e.currentTarget);
                void run("profile", {
                  name: v.get("name"),
                  title: v.get("title"),
                  days: Number(v.get("days")),
                  briefs: v.has("briefs"),
                  designs: v.has("designs"),
                });
              }}
            >
              <h2>{me.workspace ? "Settings" : "Create your workspace"}</h2>
              <p>{me.email}</p>
              <label>
                Full name
                <input
                  required
                  name="name"
                  maxLength={100}
                  defaultValue={me.name}
                />
              </label>
              <label>
                Workspace name
                <input
                  required
                  name="title"
                  maxLength={100}
                  defaultValue={me.workspace}
                />
              </label>
              <label>
                Save conversation history
                <select name="days" defaultValue={me.days}>
                  <option value={0}>Off · temporary delivery</option>
                  {[7, 30, 90].map((n) => (
                    <option value={n} key={n}>
                      {n} days
                    </option>
                  ))}
                </select>
              </label>
              <p>
                When off, replies expire after first collection or 24 hours. Use
                manual delivery when inviting to avoid uploading answers.
                Earlier saved chats retain their original expiry. Changing chat
                or design retention revokes existing invitations.
              </p>
              <label>
                <input
                  name="briefs"
                  type="checkbox"
                  defaultChecked={me.briefs}
                />
                Allow saving reviewed projects and briefs
              </label>
              <label>
                <input
                  name="designs"
                  type="checkbox"
                  defaultChecked={me.designs}
                />
                Save selected design attributes separately for 30 days
              </label>
              <button disabled={busy} className="primary">
                {me.workspace ? "Save settings" : "Create Workspace"}
              </button>
              {me.workspace && (
                <div className="actions">
                  <button
                    type="button"
                    onClick={() =>
                      confirm(
                        "Permanently delete all conversations and saved review snapshots? Original project requests and independent preferences remain.",
                      ) && run("clear")
                    }
                  >
                    Delete all conversations
                  </button>
                  <details>
                    <summary>Delete account</summary>
                    <label>
                      Confirm with your password
                      <input
                        type="password"
                        name="deletion"
                        autoComplete="current-password"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={(e) => {
                        const password = String(
                          new FormData(e.currentTarget.form!).get("deletion") ||
                            "",
                        );
                        if (!password)
                          return warn("Enter your password first.");
                        if (
                          confirm(
                            "Permanently delete this account, all projects and invitations?",
                          )
                        )
                          void run("deleteAccount", { password });
                      }}
                    >
                      Delete account permanently
                    </button>
                  </details>
                </div>
              )}
            </form>
          ) : page === "New" ? (
            <form
              className="panel"
              onSubmit={(e) => {
                e.preventDefault();
                void run(
                  "create",
                  Object.fromEntries(new FormData(e.currentTarget)),
                );
              }}
            >
              <h2>New project</h2>
              <p>
                Start with a client message. You can review the questions and
                design examples before sharing anything.
              </p>
              <label>
                Project name
                <input required name="title" maxLength={100} />
              </label>
              <label>
                Client or business name
                <input required name="client" maxLength={100} />
              </label>
              <label>
                Client email
                <input required name="email" type="email" />
              </label>
              <label>
                Industry
                <select name="industry">
                  <option value="">Suggest from request</option>
                  {me.industries.map((i) => (
                    <option key={i}>{i}</option>
                  ))}
                </select>
              </label>
              <label>
                Original request
                <textarea
                  placeholder="Paste your client’s original message…"
                  required
                  name="text"
                  maxLength={5000}
                />
              </label>
              <p>
                Saves this request and contact information until project
                deletion. Remove sensitive details first.
              </p>
              <button disabled={busy} className="primary">
                Save and open project
              </button>
            </form>
          ) : page === "Project" && current ? (
            <>
              <div className="row">
                <div>
                  <small className="eyebrow">Project workspace</small>
                  <h1>{current.title}</h1>
                </div>
                <small>
                  {current.client} · {current.state}
                </small>
              </div>
              <div className="actions">
                <button
                  className="primary"
                  onClick={save}
                  disabled={busy || !!state.busy}
                >
                  Save project
                </button>
                <button
                  onClick={() =>
                    confirm(
                      "Delete this project, all its invitations and responses permanently?",
                    ) && run("delete")
                  }
                >
                  Delete project
                </button>
              </div>
              <details
                open={section === "invite"}
                onToggle={(e) => {
                  if (e.currentTarget.open) selectSection("invite");
                  else if (section === "invite") selectSection("");
                }}
              >
                <summary>
                  <Link2 size={19} />
                  Client questionnaire · {current.industry}
                </summary>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const v = new FormData(e.currentTarget);
                    const action =
                      (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                        "value",
                      ) || "preview";
                    if (
                      action === "invite" &&
                      current.expiry &&
                      !confirm("Replace the previous invitation?")
                    )
                      return;
                    void run(action, {
                      industry: v.get("industry"),
                      intro: v.get("intro"),
                      hours: Number(v.get("hours")),
                      strict: v.has("strict"),
                      extra: String(v.get("extra")).split("\n").filter(Boolean),
                    });
                  }}
                >
                  <p>
                    {me.days
                      ? "Replies saved for " + me.days + " days."
                      : "History off · collect replies within 24 hours."}{" "}
                    Only {current.email} can verify this invitation. The
                    original request and notes stay private.
                  </p>
                  <label>
                    Business category
                    <select name="industry" defaultValue={current.industry}>
                      {me.industries.map((i) => (
                        <option key={i}>{i}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Personal introduction
                    <textarea name="intro" maxLength={600} />
                  </label>
                  <label>
                    Extra questions, one per line (up to 8)
                    <textarea name="extra" />
                  </label>
                  <label>
                    Expires in hours
                    <input
                      name="hours"
                      type="number"
                      min={1}
                      max={720}
                      defaultValue={48}
                      required
                    />
                  </label>
                  <label>
                    <input name="strict" type="checkbox" />
                    Manual handoff only · no response upload
                  </label>
                  <div className="actions">
                    <button value="preview" disabled={busy}>
                      Preview questions and designs
                    </button>
                    <button className="primary" value="invite" disabled={busy}>
                      Create private link
                    </button>
                  </div>
                </form>
                {preview && (
                  <>
                    <h3>Questions for {current.client}</h3>
                    {!preview.questions.length && (
                      <p>
                        All questions have answers. Add a follow-up above or
                        send only the design choices.
                      </p>
                    )}
                    <ol>
                      {preview.questions.map((q) => (
                        <li key={q.id}>
                          {q.when ? "If yes · " : ""}
                          {q.label}
                        </li>
                      ))}
                    </ol>
                    <Concepts form={preview} choices={{}} />
                  </>
                )}
                {link && (
                  <>
                    <input readOnly value={link} aria-label="Private link" />
                    <CopyButton label="Copy invitation link" text={link} />
                  </>
                )}
                {current.expiry && (
                  <div className="actions">
                    {current.state === "Submitted"
                      ? "Link used · submission received"
                      : "Expires " + date(current.expiry)}
                    <button
                      onClick={() => {
                        if (confirm("Revoke access now?")) {
                          share("");
                          void run("revoke");
                        }
                      }}
                    >
                      Revoke invitation
                    </button>
                  </div>
                )}
              </details>
              <details
                open={section === "chat"}
                onToggle={(e) => {
                  if (e.currentTarget.open) selectSection("chat");
                  else if (section === "chat") selectSection("");
                }}
              >
                <summary>
                  <MessagesSquare size={19} />
                  Conversations ({current.conversations.length})
                </summary>
                {!temp && !current.conversations.length && (
                  <p>
                    No replies yet. Share a questionnaire with {current.client},
                    then refresh after submission.
                  </p>
                )}
                {temp && chat(temp)}
                {current.conversations.map((m) => (
                  <div key={m.id}>
                    <small>
                      {date(m.created)} · expires {date(m.expires)}
                    </small>
                    {m.body ? (
                      chat(m.body)
                    ) : (
                      <button
                        onClick={() =>
                          confirm(
                            "Collect this message once? The server copy will be deleted.",
                          ) && run("collect", { text: m.id })
                        }
                      >
                        Collect temporary reply
                      </button>
                    )}
                    <button
                      onClick={() =>
                        confirm(
                          "Delete this conversation and the saved review snapshot containing evidence?",
                        ) && run("remove", { text: m.id })
                      }
                    >
                      Delete conversation
                    </button>
                  </div>
                ))}
              </details>
              <details
                open={section === "notes"}
                onToggle={(e) => {
                  if (e.currentTarget.open) selectSection("notes");
                  else if (section === "notes") selectSection("");
                }}
              >
                <summary>
                  <NotebookPen size={19} />
                  Business and design briefs
                </summary>
                <label>
                  Business brief
                  <textarea
                    value={business}
                    onChange={(e) => edit(e.target.value)}
                  />
                </label>
                <div className="actions">
                  <CopyButton label="Copy business brief" text={business} />
                  <Download name="business brief" content={business} />
                </div>
                <label>
                  Design preference brief
                  <textarea
                    value={design}
                    onChange={(e) => style(e.target.value)}
                  />
                </label>
                <div className="actions">
                  <CopyButton label="Copy design brief" text={design} />
                  <Download name="design brief" content={design} />
                </div>
                <p>
                  Design storage must be enabled to include design text in a
                  saved brief.
                </p>
                {current.preferences.map((v, i) => (
                  <p key={i}>
                    {Object.entries(v)
                      .map(([k, s]) => k + " · " + s)
                      .join(", ")}
                  </p>
                ))}
                {!!current.preferences.length && (
                  <button
                    onClick={() =>
                      confirm("Delete the separate saved design choices?") &&
                      run("forgetDesigns")
                    }
                  >
                    Delete saved choices
                  </button>
                )}
              </details>
              <HomePage embedded />
            </>
          ) : (
            <Library
              key={page}
              me={me}
              page={page}
              navigate={navigate}
              open={open}
            />
          )}
        </main>
      </div>
    </Workspace.Provider>
  );
}
