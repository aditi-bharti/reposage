import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import { ArrowUp, Loader2 } from "lucide-react";
import PageHeader from "../components/PageHeader";
import { askQuestion, clearChatHistory, getChatHistory, getRepo } from "../api";

const SUGGESTIONS = [
  "What does this project do?",
  "Where is the main entry point?",
  "How is configuration handled?",
];

const CITATION = /\[([^\[\]:]+):(\d+)-(\d+)\]/g;

// Turns [path:10-20] in the answer into a clickable link to the matching source
function linkCitations(text, sources) {
  // Split [a.py:1-2, b.py:3-4] into separate citations
  const split = text.replace(
    /\[([^\[\],]+:\d+-\d+(?:,\s*[^\[\],]+:\d+-\d+)+)\]/g,
    (_, list) => list.split(/,\s*/).map((c) => `[${c}]`).join(" ")
  );
  return split.replace(CITATION, (full, path, a, b) => {
    const i = sources.findIndex(
      (s) => s.file_path === path && s.start_line === Number(a) && s.end_line === Number(b)
    );
    const name = path.split("/").pop().replaceAll("_", "\\_");
    return i === -1 ? "" : `[${name}:${a}-${b}](#src-${i})`;
  });
}

function Answer({ text, sources, onCite }) {
  const components = {
    a: ({ href, children }) => {
      const m = /^#src-(\d+)$/.exec(href || "");
      if (!m) {
        return (
          <a href={href} target="_blank" rel="noreferrer" className="text-accent underline">
            {children}
          </a>
        );
      }
      const i = Number(m[1]);
      return (
        <button
          type="button"
          onClick={() => onCite(i)}
          title={sources[i].file_path}
          className="mx-0.5 rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[11.5px] text-accent hover:border-accent"
        >
          {children}
        </button>
      );
    },
  };
  return (
    <div className="chat-md">
      <ReactMarkdown components={components}>{linkCitations(text, sources)}</ReactMarkdown>
    </div>
  );
}

function CodeBlock({ source }) {
  const lines = source.code.split("\n");
  return (
    <pre className="overflow-auto py-3 font-mono text-[14px] leading-5">
      {lines.map((line, i) => (
        <div key={i} className="flex px-3">
          <span className="w-10 shrink-0 select-none pr-3 text-right text-faint">
            {source.start_line + i}
          </span>
          <span className="whitespace-pre">{line}</span>
        </div>
      ))}
    </pre>
  );
}

export default function Chat() {
  const { repoId } = useParams();
  const [repo, setRepo] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(null); // { sources, index }
  const bottomRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setMessages([]);
    setSelected(null);
    setRepo(null);
    setLoadError("");
    getRepo(repoId)
      .then((r) => !cancelled && setRepo(r))
      .catch((e) => !cancelled && setLoadError(e.message));
    getChatHistory(repoId)
      .then((rows) => {
        if (cancelled) return;
        const old = rows.flatMap((r) => [
          { role: "user", text: r.question },
          { role: "assistant", text: r.answer, sources: r.sources },
        ]);
        setMessages((m) => [...old, ...m]);
      })
      .catch((e) => !cancelled && setLoadError(e.message));
    return () => {
      cancelled = true;
    };
  }, [repoId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function clearHistory() {
    try {
      await clearChatHistory(repoId);
      setMessages([]);
      setSelected(null);
      setLoadError("");
    } catch (e) {
      setLoadError(e.message);
    }
  }

  async function send(text) {
    const question = text.trim();
    if (!question || loading) return;
    setInput("");
    setMessages((m) => [...m, { role: "user", text: question }]);
    setLoading(true);
    try {
      const data = await askQuestion(Number(repoId), question);
      setMessages((m) => [...m, { role: "assistant", text: data.answer, sources: data.sources }]);
      if (data.sources.length) setSelected({ sources: data.sources, index: 0 });
    } catch (err) {
      setMessages((m) => [...m, { role: "assistant", text: err.message, sources: [], error: true }]);
    } finally {
      setLoading(false);
    }
  }

  const ready = repo && repo.status === "done";

  return (
    <>
      <PageHeader title={repo ? `Chat: ${repo.name}` : "Chat"} />
      <div className="flex min-h-0 flex-1">
        <section className="flex min-w-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto px-6 py-6">
            <div className="mx-auto max-w-2xl space-y-6">
              {loadError && <p className="text-[15px] text-danger">{loadError}</p>}
              {repo && !ready && (
                <p className="text-[15px] text-muted">
                  This repository is not ready yet (status: {repo.status}).
                </p>
              )}

              {ready && messages.length === 0 && (
                <div className="rounded-lg border border-line bg-surface p-5">
                  <h2 className="text-base font-semibold">Ask about this codebase</h2>
                  <p className="mt-1 text-[15px] text-muted">
                    Answers use only the code in the repository and cite the files and lines they
                    came from.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => send(s)}
                        className="rounded-md border border-line-strong px-3 py-1.5 text-[15px] text-ink transition-colors hover:bg-canvas"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.length > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={clearHistory}
                    disabled={loading}
                    className="text-[14px] text-muted hover:text-danger disabled:opacity-50"
                  >
                    Clear history
                  </button>
                </div>
              )}

              {messages.map((m, i) => (
                <div key={i}>
                  <div className="mb-1 text-[14px] font-medium text-muted">
                    {m.role === "user" ? "You" : "RepoSage"}
                  </div>
                  {m.role === "user" ? (
                    <p className="whitespace-pre-wrap text-[13.5px] leading-6">{m.text}</p>
                  ) : m.error ? (
                    <p className="text-[15px] text-danger">{m.text}</p>
                  ) : (
                    <div className="rounded-lg border border-line bg-surface px-4 py-3 text-[13.5px]">
                      <Answer
                        text={m.text}
                        sources={m.sources}
                        onCite={(index) => setSelected({ sources: m.sources, index })}
                      />
                    </div>
                  )}
                </div>
              ))}

              {loading && (
                <div className="flex items-center gap-2 text-[15px] text-muted">
                  <Loader2 size={14} className="animate-spin" />
                  Searching the code and writing an answer...
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          </div>

          <div className="border-t border-line bg-surface px-6 py-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
              className="mx-auto flex max-w-2xl items-end gap-2"
            >
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send(input);
                  }
                }}
                rows={1}
                disabled={!ready}
                placeholder={ready ? "Ask a question about the code" : "Repository not ready"}
                className="max-h-40 min-h-9 flex-1 resize-none rounded-md border border-line-strong bg-surface px-3 py-2 text-[15px] outline-none placeholder:text-faint focus:border-accent focus:ring-1 focus:ring-accent disabled:bg-canvas"
              />
              <button
                type="submit"
                disabled={!ready || loading || !input.trim()}
                aria-label="Send"
                className="flex h-9 w-9 items-center justify-center rounded-md bg-accent text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ArrowUp size={20} />
              </button>
            </form>
          </div>
        </section>

        <aside className="hidden w-[440px] shrink-0 flex-col border-l border-line bg-surface lg:flex">
          <div className="flex h-10 shrink-0 items-center border-b border-line px-4 text-[14px] font-medium text-muted">
            Sources
          </div>
          {selected ? (
            <>
              <ul className="max-h-56 shrink-0 overflow-y-auto border-b border-line">
                {selected.sources.map((s, i) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => setSelected({ ...selected, index: i })}
                      className={`flex w-full flex-col px-4 py-2 text-left hover:bg-canvas ${
                        i === selected.index ? "bg-canvas" : ""
                      }`}
                    >
                      <span className="truncate font-mono text-[14px]">
                        {s.file_path}:{s.start_line}-{s.end_line}
                      </span>
                      <span className="truncate text-[14px] text-muted">
                        {s.parent ? `${s.parent}.` : ""}
                        {s.name}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="min-h-0 flex-1 overflow-auto">
                <CodeBlock source={selected.sources[selected.index]} />
              </div>
            </>
          ) : (
            <p className="p-4 text-[15px] text-muted">Code cited in an answer appears here.</p>
          )}
        </aside>
      </div>
    </>
  );
}