import { Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import Scene from "./components/Scene";
import Chat from "./pages/Chat";
import Compare from "./pages/Compare";
import Docs from "./pages/Docs";
import FixFirst from "./pages/FixFirst";
import FunctionRisk from "./pages/FunctionRisk";
import Graph from "./pages/Graph";
import Home from "./pages/Home";
import Onboarding from "./pages/Onboarding";
import Overview from "./pages/Overview";
import Pulls from "./pages/Pulls";
import Quality from "./pages/Quality";
import Repositories from "./pages/Repositories";
import Risk from "./pages/Risk";
import Search from "./pages/Search";
import Secrets from "./pages/Secrets";

export default function App() {
  return (
    <>
      <Scene />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/repositories" element={<Repositories />} />
          <Route path="/repos/:repoId/overview" element={<Overview />} />
          <Route path="/repos/:repoId/chat" element={<Chat />} />
          <Route path="/repos/:repoId/search" element={<Search />} />
          <Route path="/repos/:repoId/graph" element={<Graph />} />
          <Route path="/repos/:repoId/quality" element={<Quality />} />
          <Route path="/repos/:repoId/risk" element={<Risk />} />
          <Route path="/repos/:repoId/fix-first" element={<FixFirst />} />
          <Route path="/repos/:repoId/functions" element={<FunctionRisk />} />
          <Route path="/repos/:repoId/pulls" element={<Pulls />} />
          <Route path="/repos/:repoId/docs" element={<Docs />} />
          <Route path="/repos/:repoId/onboarding" element={<Onboarding />} />
          <Route path="/repos/:repoId/secrets" element={<Secrets />} />
          <Route path="/compare" element={<Compare />} />
          <Route
            path="*"
            element={<div className="p-6 text-[13px] text-muted">Page not found.</div>}
          />
        </Route>
      </Routes>
    </>
  );
}