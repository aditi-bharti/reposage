import { Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import Chat from "./pages/Chat";
import Graph from "./pages/Graph";
import Quality from "./pages/Quality";
import Repositories from "./pages/Repositories";
import Risk from "./pages/Risk";
import Pulls from "./pages/Pulls";
import Docs from "./pages/Docs";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Repositories />} />
        <Route path="/repos/:repoId/chat" element={<Chat />} />
        <Route path="/repos/:repoId/graph" element={<Graph />} />
        <Route path="/repos/:repoId/quality" element={<Quality />} />
        <Route path="/repos/:repoId/risk" element={<Risk />} />
        <Route path="/repos/:repoId/pulls" element={<Pulls />} />
        <Route path="/repos/:repoId/docs" element={<Docs />} />
        <Route
          path="*"
          element={<div className="p-6 text-[13px] text-muted">Page not found.</div>}
        />
      </Route>
    </Routes>
  );
}