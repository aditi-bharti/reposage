export const API = import.meta.env.PROD ? "" : "http://localhost:8000";
async function request(path, options) {
  let res;
  try {
    res = await fetch(`${API}${path}`, options);
  } catch {
    throw new Error("Cannot reach the API. Is the backend running?");
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(
      typeof data.detail === "string" ? data.detail : `Request failed (${res.status})`
    );
  }
  return res.json();
}

const jsonPost = (body) => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const listRepos = () => request("/repos");
export const getRepo = (id) => request(`/repos/${id}`);
export const analyzeRepo = (url) => request("/repos", jsonPost({ url }));
export const deleteRepo = (id) => request(`/repos/${id}`, { method: "DELETE" });
export const askQuestion = (repoId, question) =>
  request("/chat", jsonPost({ repo_id: repoId, question }));
export const getGraph = (repoId) => request(`/graph/${repoId}`);
export const getFileGraph = (repoId, path) =>
  request(`/graph/${repoId}/file?path=${encodeURIComponent(path)}`);
export const getQuality = (repoId) => request(`/quality/${repoId}`);
export const getOverview = (repoId) => request(`/overview/${repoId}`);
export const getRisk = (repoId) => request(`/risk/${repoId}`);
export const rerunRisk = (repoId) => request(`/risk/${repoId}/run`, { method: "POST" });
export const getFixFirst = (repoId) => request(`/fix-first/${repoId}`);
export const getFunctionRisk = (repoId) => request(`/function-risk/${repoId}`);
export const getOnboarding = (repoId, refresh = false) =>
  request(`/onboarding/${repoId}?refresh=${refresh}`);
export const getDocs = (repoId, refresh = false) =>
  request(`/documentation/${repoId}?refresh=${refresh}`);export const searchCode = (repoId, q, includeTests = false) =>
  request(`/search/${repoId}?q=${encodeURIComponent(q)}&include_tests=${includeTests}`);
export const getSecrets = (repoId) => request(`/secrets/${repoId}`);
export const getDocsProgress = (repoId) => request(`/documentation/${repoId}/progress`);
export const getChatHistory = (repoId) => request(`/chat/history/${repoId}`);
export const clearChatHistory = (repoId) =>
  request(`/chat/history/${repoId}`, { method: "DELETE" });
export const getRiskHistory = (repoId) => request(`/risk/${repoId}/history`);