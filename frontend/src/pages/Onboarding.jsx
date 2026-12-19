import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { useParams } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { getOnboarding } from "../api";

export default function Onboarding() {
  const { repoId } = useParams();
  const [text, setText] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setText(null);
    setError("");
    getOnboarding(repoId)
      .then((d) => setText(d.markdown))
      .catch((e) => setError(e.message));
  }, [repoId]);

  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "ONBOARDING.md";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <PageHeader title="Onboarding guide">
        {text && (
          <button
            onClick={download}
            className="rounded-md border border-line-strong px-3 py-1 text-[13px] text-muted transition-colors hover:text-ink"
          >
            Download .md
          </button>
        )}
      </PageHeader>
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-3xl px-6 py-6">
          {error && <p className="text-[13px] text-danger">{error}</p>}
          {!error && !text && (
            <p className="text-[13px] text-muted">Writing the guide. This can take a minute.</p>
          )}
          {text && (
            <article className="chat-md fade-up rounded-lg border border-line bg-surface p-6 text-[14px]">
              <ReactMarkdown>{text}</ReactMarkdown>
            </article>
          )}
        </div>
      </div>
    </>
  );
}