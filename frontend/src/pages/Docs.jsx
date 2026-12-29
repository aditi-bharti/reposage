import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { getDocs, getDocsProgress } from "../api";
import { downloadPdf } from "../pdf";

export default function Docs() {
  const { repoId } = useParams();
  const [text, setText] = useState(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");

  useEffect(() => {
    if (text || error) return;
    setProgress("");
    const timer = setInterval(() => {
      getDocsProgress(repoId)
        .then((d) => setProgress(d.message))
        .catch(() => {});
    }, 2000);
    return () => clearInterval(timer);
  }, [repoId, text, error]);

  function load(refresh) {
    setText(null);
    setError("");
    getDocs(repoId, refresh)
      .then((d) => setText(d.markdown))
      .catch((e) => setError(e.message));
  }

  useEffect(() => {
    load(false);
  }, [repoId]);

  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "DOCUMENTATION.md";
    a.click();
    URL.revokeObjectURL(url);
  }

  const button = "rounded-md border border-line-strong px-3 py-1 text-[13px] text-muted hover:text-ink";

  return (
    <>
      <PageHeader title="Documentation">
        {(text || error) && (
          <div className="flex gap-2">
            <button onClick={() => load(true)} className={button}>Regenerate</button>
            {text && <button onClick={download} className={button}>Download .md</button>}
            {text && <button onClick={() => downloadPdf("doc-content")} className={button}>Download PDF</button>}
          </div>
        )}
      </PageHeader>
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-4xl px-6 py-6">
          {error && <p className="text-[13px] text-danger">{error}</p>}
          {!error && !text && (
            <p className="text-[13px] text-muted">
              {progress || "Loading documentation. The first time can take a few minutes."}
            </p>
          )}
          {text && (
            <div id="doc-content">
              <pre className="whitespace-pre-wrap rounded-lg border border-line bg-surface p-5 font-mono text-[12px] leading-relaxed">
                {text}
              </pre>
            </div>
          )}
        </div>
      </div>
    </>
  );
}