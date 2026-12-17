import { Navigate, Outlet, useLocation } from "react-router-dom";
import { canonicalAiHref } from "@/config/aiWorkspaceNav";

/** AI 区薄壳：观测走 AiObservationLayout；配置自带工具条。 */
export default function AiLayout() {
  const { pathname, search, hash, state } = useLocation();
  const href = pathname + search + hash;
  const canonical = canonicalAiHref(href);
  if (canonical !== href) return <Navigate to={canonical} state={state} replace />;
  return (
    <div data-ui-zone="ai-native" className="w-full">
      <Outlet />
    </div>
  );
}
