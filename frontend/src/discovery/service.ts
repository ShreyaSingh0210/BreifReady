import type { Project } from "../types/project";
import type { Draft } from "../store/projectStore";
export type Snapshot = {
  text?: string;
  project?: Project;
  draft?: Draft;
  business: string;
  design: string;
};
export type Conversation = {
  turns: { id: string; question: string; answer: string }[];
  choices: Record<string, string>;
  feedback: string;
};
export type Item = {
  id: string;
  title: string;
  version: number;
  industry: string;
  client: string;
  email: string;
  text: string;
  state: string;
  updated: number;
  expiry: number | null;
  snapshot: Snapshot | null;
  preferences: Record<string, string>[];
  conversations: {
    id: string;
    created: number;
    expires: number;
    temporary: boolean;
    body: Conversation | null;
  }[];
};
export type Account = {
  name: string;
  email: string;
  workspace: string;
  days: number;
  briefs: boolean;
  designs: boolean;
  industries: string[];
  projects: Item[];
};
export type Form = {
  industry: string;
  title: string;
  client: string;
  intro: string;
  days: number;
  strict: boolean;
  designs: boolean;
  product: string;
  styles: string[];
  questions: { id: string; label: string; options: string[]; when: string }[];
};
export async function api<T = unknown>(path: string, body: object): Promise<T> {
  const r = await fetch(
    (import.meta.env.VITE_API_URL || "/api").replace(/\/+$/, "") +
      "/private/" +
      path,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-BriefReady": "1" },
      credentials: "include",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify(body),
    },
  );
  const value = await r.json().catch(() => null);
  if (!r.ok || !value)
    throw Error(value?.message || "Workspace unavailable. Please retry.");
  return value;
}
export const load = () => api<Account>("workspace", { action: "load" });
export const describe = (b: Conversation) =>
  b.turns.map((t) => t.question + "\n" + t.answer).join("\n\n") +
  "\n" +
  Object.entries(b.choices)
    .map(([k, v]) => k + " · " + v)
    .join("\n") +
  "\n" +
  b.feedback;
