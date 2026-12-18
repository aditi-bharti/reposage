import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { API } from "../api";

export default function Docs() {
  const { repoId } = useParams();
  const [text, setText] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setText(null);
    setError("");
    fetch(`${API}/documentation/${repoId}`)
      .then((r) => {
        if (!r.ok) throw new Error("Could not generate documentation.");
        return r.json();
      })
      .then((d) => setText(d.markdown))
      .catch((e) => setError(e.message));
  }, [repoId]);

  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "DOCUMENTATION.md";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <PageHeader title="Documentation" />
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-4xl space-y-4 px-6 py-6">
          {error && <p className="text-[13px] text-danger">{error}</p>}
          {!error && !text && (
            <p className="text-[13px] text-muted">Generating documentation. This can take a minute.</p>
          )}
          {text && (
            <>
              <button
                onClick={download}
                className="rounded-md bg-accent px-4 py-2 text-[13px] font-medium text-white"
              >
                Download .md
              </button>
              <pre className="whitespace-pre-wrap rounded-lg border border-line bg-surface p-5 font-mono text-[12px] leading-relaxed">
                {text}
              </pre>
            </>
          )}
        </div>
      </div>
    </>
  );
}