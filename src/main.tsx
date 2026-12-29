import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
// Poppins covers Latin when MiSans is unavailable; JetBrains Mono remains independent.
import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-500.css";
import "@fontsource/poppins/latin-600.css";
import "@fontsource/poppins/latin-700.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-500.css";
import "@fontsource/jetbrains-mono/latin-700.css";
/* 全局壳层样式；页面/组件级 CSS 随路由懒加载导入 */
import "./styles/console/tokens.css";
import "./styles/console/app.css";
import "./styles/console/console-hub.css";
import "./styles/ui-atoms.css";
import "./styles/react-parity-pass.css";
import "./index.css";
import "./styles/console/control-foundation.css";
import "./styles/console/surface-foundation.css";
import "./styles/console/liquid-surface.css";
import "./styles/console/motion.css";
import App from "./App";
import RouteRecoveryPage from "./components/RouteRecoveryPage";
import { applyShellTheme, installSystemThemeWatcher } from "./theme/applyShellTheme";
import { waitForInitialFont } from "./theme/fontPreferences";
import { installFocusModality } from "./utils/installFocusModality";
import { installOverflowHints } from "./utils/installOverflowHints";

installFocusModality();
installOverflowHints();
applyShellTheme();
installSystemThemeWatcher();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 1,
      refetchOnWindowFocus: false,
      refetchIntervalInBackground: false,
    },
  },
});

const router = createBrowserRouter(
  [{ path: "*", element: <App />, errorElement: <RouteRecoveryPage standalone /> }],
  { basename: import.meta.env.BASE_URL.replace(/\/$/, "") || "/pallas" },
);

void waitForInitialFont().then(() => createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
));
