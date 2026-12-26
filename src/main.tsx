import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { api } from "@/lib/tauriApi";
import { initBuiltinBackgroundsDir } from "@/lib/visorStyles";
import App from "@/App";
import "@fontsource/montserrat/400.css";
import "@fontsource/montserrat/700.css";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "@fontsource/lato/400.css";
import "@fontsource/lato/700.css";
import "@fontsource/lora/400.css";
import "@fontsource/lora/700.css";
import "@fontsource/outfit/400.css";
import "@fontsource/outfit/700.css";
import "@fontsource/dancing-script/400.css";
import "@fontsource/dancing-script/700.css";
import "@fontsource/changa-one/400.css";
import "@fontsource/mea-culpa/400.css";
import "@/index.css";

// Persist unhandled frontend errors to the local rotating log file
window.addEventListener("error", (ev) => {
  void api.writeAppLog("ERROR", "window", ev.message || "Unhandled error");
});
window.addEventListener("unhandledrejection", (ev) => {
  const reason = ev.reason instanceof Error ? ev.reason.message : String(ev.reason);
  void api.writeAppLog("ERROR", "promise", reason);
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

void initBuiltinBackgroundsDir().finally(() => {
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={150}>
          <App />
        </TooltipProvider>
      </QueryClientProvider>
    </React.StrictMode>
  );
});
