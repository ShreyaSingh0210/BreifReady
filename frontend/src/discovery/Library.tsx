import { useState } from "react";
import {
  ArrowUpRight,
  FolderPlus,
  MessageSquare,
  FileText,
  Search,
  Clock3,
  FolderOpen,
  Users,
  Palette,
  Settings,
  LayoutGrid,
  RefreshCw,
  Plus,
} from "lucide-react";
import type { Account, Item } from "./service";
import BriefIllustration from "../components/layout/BriefIllustration";
const sections = [
  ["My Projects", LayoutGrid],
  ["Clients", Users],
  ["Conversations", MessageSquare],
  ["Design References", Palette],
  ["Project Briefs", FileText],
  ["Settings", Settings],
] as const;
export function Rail({
  me,
  current,
  page,
  navigate,
  refresh,
  busy,
}: {
  me: Account;
  current?: Item;
  page: string;
  navigate: (s: string) => void;
  refresh: () => void;
  busy: boolean;
}) {
  return (
    <aside className="rail" aria-label="Workspace">
      <div className="member">
        <b>{me.name.slice(0, 1).toUpperCase()}</b>
        <div>
          {me.name}
          <small>Freelancer</small>
        </div>
      </div>
      {sections.map(([label, Icon]) => (
        <button
          key={label}
          aria-pressed={page === label}
          onClick={() => navigate(label)}
          disabled={busy}
        >
          <Icon size={18} />
          {label}
        </button>
      ))}
      {current && (
        <button
          aria-pressed={page === "Project"}
          disabled={busy}
          onClick={() => navigate("Project")}
        >
          <FolderOpen size={18} />
          {current.title}
        </button>
      )}
      <button onClick={refresh} disabled={busy}>
        <RefreshCw size={17} />
        Refresh
      </button>
    </aside>
  );
}
const info: Record<string, string> = {
  "My Projects": "Manage client requests, private invitations and briefs.",
  Clients: "Find the project linked to each client.",
  Conversations: "Review saved responses and collect temporary replies here.",
  "Design References": "Compare design choices your clients have shared.",
  "Project Briefs": "Reopen a saved project to review or export the brief.",
};
export function Library({
  me,
  page,
  open,
  navigate,
}: {
  me: Account;
  page: string;
  open: (p: Item) => void;
  navigate: (s: string) => void;
}) {
  const [query, search] = useState("");
  const projects = me.projects;
  const visible = projects.filter(
    (p) =>
      [p.title, p.client, p.email, p.industry]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()) &&
      (page !== "Conversations" || p.conversations.length) &&
      (page !== "Project Briefs" || p.snapshot) &&
      (page !== "Design References" ||
        p.preferences.length ||
        p.conversations.some(
          (m) => m.body && Object.keys(m.body.choices).length,
        )),
  );
  return (
    <>
      <div className="row">
        <div>
          <h1>{page}</h1>
          <p>{info[page]}</p>
        </div>
        <button className="primary" onClick={() => navigate("New")}>
          <Plus size={18} />
          New project
        </button>
      </div>
      {page === "My Projects" && (
        <div className="metrics">
          {(
            [
              ["Projects", projects.length, FolderOpen, "My Projects"],
              [
                "Awaiting reply",
                projects.filter((p) => ["Issued", "Verified"].includes(p.state))
                  .length,
                Clock3,
                "My Projects",
              ],
              [
                "Replies",
                projects.reduce((sum, p) => sum + p.conversations.length, 0),
                MessageSquare,
                "Conversations",
              ],
              [
                "Saved projects",
                projects.filter((p) => p.snapshot).length,
                FileText,
                "Project Briefs",
              ],
            ] as const
          ).map(([label, value, Icon, dest]) => (
            <div key={label}>
              <Icon size={20} />
              <b>{value}</b>
              <small>{label}</small>
              {dest !== page && (
                <button
                  aria-label={"View " + dest}
                  onClick={() => navigate(dest)}
                >
                  <ArrowUpRight size={16} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {projects.length > 0 && (
        <div className="searchProjects">
          <Search size={18} />
          <input
            aria-label="Search"
            placeholder="Search by project, client or industry"
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
      )}
      {!visible.length && (
        <section className="panel welcome">
          <div>
            <h2>
              {query
                ? "No matches"
                : page === "My Projects"
                  ? "Create your first project brief"
                  : "Nothing here yet"}
            </h2>
            <p>
              {query
                ? "Try another name or clear your search."
                : page === "Conversations"
                  ? "Create a private link inside a project. Once the client submits, choose Refresh to see their answers."
                  : page === "Project Briefs"
                    ? "Enable project saving in Settings, then choose Save project from your review."
                    : page === "Design References"
                      ? "Enable design storage in Settings or save a conversation with client selections."
                      : "Paste a client’s message, tailor their questionnaire and send a private link."}
            </p>
            {!query && (
              <button
                onClick={() =>
                  navigate(page === "My Projects" ? "New" : "My Projects")
                }
              >
                <FolderPlus size={18} />
                {page === "My Projects" ? "Start a project" : "Go to projects"}
              </button>
            )}
          </div>
          <BriefIllustration />
        </section>
      )}
      {visible.map((p) => {
        const latest = p.conversations[0];
        const prefs = p.preferences.length
          ? p.preferences
          : p.conversations
              .map((m) => m.body?.choices || {})
              .filter((v) => Object.keys(v).length);
        return (
          <section className="panel projectRow" key={p.id}>
            <div className="row">
              <div>
                <small className="eyebrow">
                  {p.industry} · {p.state}
                </small>
                <h3>{page === "Clients" ? p.client : p.title}</h3>
                <p>
                  {page === "Clients" ? p.email + " · " + p.title : p.client} ·{" "}
                  {p.conversations.length}{" "}
                  {p.conversations.length === 1 ? "reply" : "replies"}
                </p>
                <small>
                  Updated {new Date(p.updated * 1000).toLocaleString()}
                </small>
              </div>
              <button onClick={() => open(p)}>
                {page === "Conversations"
                  ? "Read replies"
                  : page === "Design References"
                    ? "View designs"
                    : page === "Project Briefs"
                      ? "Review brief"
                      : "Open project"}{" "}
                <ArrowUpRight size={17} />
              </button>
            </div>
            {page === "Conversations" && latest && (
              <p className="excerpt">
                {latest.temporary
                  ? "Temporary reply · collect once"
                  : latest.body?.turns.find(
                      (t) => !["Skip", "Not sure"].includes(t.answer),
                    )?.answer || "Design feedback received"}
              </p>
            )}
            {page === "Design References" &&
              prefs.map((pref, i) => (
                <div key={i} className="actions">
                  {Object.entries(pref).map(([k, v]) => (
                    <small key={k}>
                      {k} · {v}
                    </small>
                  ))}
                </div>
              ))}
          </section>
        );
      })}
    </>
  );
}
export function Download({ name, content }: { name: string; content: string }) {
  return (
    <button
      disabled={!content.trim()}
      onClick={() => {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(
          new Blob([content], { type: "text/plain;charset=utf-8" }),
        );
        link.download = name + ".txt";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 2000);
      }}
    >
      Download {name}
    </button>
  );
}
