import BriefIllustration from "../components/layout/BriefIllustration";
import { InfoDialog } from "../components/common/Controls";
import { ShieldCheck } from "lucide-react";
import { useEffect } from "react";
import RequestInput from "../components/request/RequestInput";
import { useProject, submit, reset } from "../store/projectStore";
import AnalysisPage from "./AnalysisPage";
import BriefPage from "./BriefPage";
import ReviewControls from "../components/analysis/ReviewControls";
export default function HomePage({
  embedded = false,
}: { embedded?: boolean } = {}) {
  const { project, busy, error, draft, showBrief, preview, reply, previous } =
    useProject();
  useEffect(() => {
    if (project) {
      document.querySelector("main")?.scrollIntoView?.({ block: "start" });
      document
        .querySelector<HTMLElement>("#workspace-start")
        ?.focus({ preventScroll: true });
    }
  }, [project?.projectId, showBrief, !!preview]);
  return (
    <>
      {!project ? (
        <>
          {!embedded && (
            <div className="intro">
              <div>
                <h1>
                  Turn information
                  <br />
                  into <em>understanding.</em>
                </h1>
                <p>
                  Find requirements, check the evidence and turn a client’s
                  request into a clear project brief.
                </p>
              </div>
              <BriefIllustration />
            </div>
          )}
          <RequestInput />
        </>
      ) : (
        <>
          <div
            className="workspaceBar"
            id="workspace-start"
            tabIndex={-1}
            role="region"
            aria-label={
              preview
                ? "Compare drafts"
                : showBrief
                  ? "Brief workspace"
                  : "Review requirements"
            }
          >
            <div className="actions">
              {showBrief ? (
                <button
                  disabled={!!busy || !!preview || !!reply}
                  onClick={() => useProject.setState({ showBrief: false })}
                >
                  Back to review
                </button>
              ) : (
                <>
                  {draft && (
                    <button
                      disabled={!!busy}
                      onClick={() => useProject.setState({ showBrief: true })}
                    >
                      Open draft
                    </button>
                  )}
                </>
              )}
              <button disabled={!!busy} onClick={reset}>
                Reset project
              </button>
              <button
                className="primary"
                disabled={!!busy || !!preview || !!reply}
                onClick={() => submit()}
              >
                {draft ? "Regenerate brief" : "Generate brief"}
              </button>
            </div>
            <small>Refreshing clears reviews and draft edits.</small>
            {previous && !showBrief && (
              <details>
                <summary>
                  Previous review (revision {previous.project.revision})
                </summary>
                <ul>
                  {previous.project.requirements.map((r) => (
                    <li key={r.id}>
                      {r.title} - {r.value} ({r.reviewStatus})
                    </li>
                  ))}
                </ul>
                {previous.draft && <pre>{previous.draft.brief}</pre>}
              </details>
            )}
            {busy && <p role="status">{busy}</p>}
            {error && <p role="alert">{error}</p>}
          </div>
          {showBrief && draft ? (
            <BriefPage draft={draft} />
          ) : (
            <>
              <ReviewControls />
              <AnalysisPage key={project.projectId} project={project} />
            </>
          )}
        </>
      )}
      <footer>
        Refreshing clears unsaved changes.
        <InfoDialog
          title="How your text is used"
          trigger={
            <>
              <ShieldCheck />
              Data privacy
            </>
          }
        >
          <p>
            Remove personal details and confidential information before you
            start. The API receives your request and project history when you
            analyze or review a project.
          </p>
          <p>
            Live analysis may send text to external AI services. Demo mode uses
            the sample without a model call. Browser storage keeps the theme and
            demo workspace name. Account projects and saved conversations remain
            on the server according to your workspace settings.
          </p>
        </InfoDialog>
      </footer>
    </>
  );
}
