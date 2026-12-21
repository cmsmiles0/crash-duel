import { createRoot } from "react-dom/client";
import "./styles.css";
import App from "./App";

if (new URLSearchParams(location.search).has("check")) import("./check").then((c) => c.startCheck());

createRoot(document.getElementById("root")!).render(<App />);
