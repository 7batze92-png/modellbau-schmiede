import { createRoot } from "react-dom/client";
import Home from "@/app/page";
import "@/app/globals.css";

createRoot(document.getElementById("root")!).render(<Home/>);
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load",()=>{
    void navigator.serviceWorker.register(new URL("./sw.js",document.baseURI)).catch(()=>{});
  });
}
