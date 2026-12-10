import { Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import Chat from "./pages/Chat";
import Repositories from "./pages/Repositories";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Repositories />} />
        <Route path="/repos/:repoId/chat" element={<Chat />} />
        <Route
          path="*"
          element={<div className="p-6 text-[13px] text-muted">Page not found.</div>}
        />
      </Route>
    </Routes>
  );
}