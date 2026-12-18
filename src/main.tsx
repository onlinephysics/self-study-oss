import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Root element not found");

// Deliberately no StrictMode: the SQLite OPFS pool worker must not be created twice in dev.
createRoot(rootElement).render(<App />);
