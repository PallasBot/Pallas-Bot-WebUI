import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation, useParams, useSearchParams } from "react-router-dom";
import ConsolePageSkeleton from "@/components/ConsolePageSkeleton";
import RouteRecoveryPage from "@/components/RouteRecoveryPage";
import ConsoleSetupGuard from "@/components/ConsoleSetupGuard";
import { commonConfigLegacyRedirectPath } from "@/utils/commonConfigRedirects";
import { AI_OBSERVATION_DEFAULT_PATH } from "@/config/aiObservationSections";
import { canonicalSessionSearch } from "@/config/aiWorkspaceNav";

const LoginPage = lazy(() => import("@/pages/LoginPage"));
const AppShell = lazy(() => import("@/layout/AppShell"));
const HomePage = lazy(() => import("@/pages/HomePage"));
const ChartsPage = lazy(() => import("@/pages/ChartsPage"));
const RepeaterPage = lazy(() => import("@/pages/RepeaterPage"));
const TasksWorkspacePage = lazy(() => import("@/pages/TasksWorkspacePage"));
const SettingsPage = lazy(() => import("@/pages/SettingsPage"));
const CommunityGalleryPage = lazy(() => import("@/pages/CommunityGalleryPage"));
const CommunityPage = lazy(() => import("@/pages/CommunityPage"));
const DatabaseBackupsPage = lazy(() => import("@/pages/DatabaseBackupsPage"));
const DatabasePage = lazy(() => import("@/pages/DatabasePage"));
const BlacklistPage = lazy(() => import("@/pages/BlacklistPage"));
const InboundFilterPage = lazy(() => import("@/pages/InboundFilterPage"));
const FileManagerPage = lazy(() => import("@/pages/FileManagerPage"));
const DataPacksPage = lazy(() => import("@/pages/DataPacksPage"));
const FriendsGroupsPage = lazy(() => import("@/pages/FriendsGroupsPage"));
const InstancesPage = lazy(() => import("@/pages/InstancesPage"));
const LogErrorsPage = lazy(() => import("@/pages/LogErrorsPage"));
const LogsPage = lazy(() => import("@/pages/LogsPage"));
const PluginStorePage = lazy(() => import("@/pages/PluginStorePage"));
const PluginsPage = lazy(() => import("@/pages/PluginsPage"));
const PreferencesPage = lazy(() => import("@/pages/PreferencesPage"));
const SetupWizardPage = lazy(() => import("@/pages/SetupWizardPage"));
const ProtocolPage = lazy(() => import("@/pages/ProtocolPage"));
const ProtocolAccountsTab = lazy(() => import("@/pages/protocol/ProtocolAccountsTab"));
const UpdatePage = lazy(() => import("@/pages/UpdatePage"));
const AiConfigPage = lazy(() => import("@/pages/ai/AiConfigPage"));
const MediaPage = lazy(() => import("@/pages/media/MediaPage"));
const AiGovernancePage = lazy(() => import("@/pages/ai/governance/AiGovernancePage"));
const AiStickerLabelsPage = lazy(() => import("@/pages/ai/AiStickerLabelsPage"));
const AiGrowthWorkspace = lazy(() => import("@/pages/ai/AiGrowthWorkspace"));
const AiHistoryPage = lazy(() => import("@/pages/ai/AiHistoryPage"));
const AiLayout = lazy(() => import("@/pages/ai/AiLayout"));
const AiLogsPage = lazy(() => import("@/pages/ai/AiLogsPage"));
const AiToolsPage = lazy(() => import("@/pages/ai/AiToolsPage"));
const AiObservationLayout = lazy(() => import("@/pages/ai/AiObservationLayout"));
const AiStatisticsPage = lazy(() => import("@/pages/ai/AiStatisticsPage"));

function CommonConfigLegacyRedirect({ fromPathParam = false }: { fromPathParam?: boolean }) {
  const { sectionId } = useParams();
  const [search] = useSearchParams();
  const id = fromPathParam ? String(sectionId || "") : String(search.get("section") || "");
  if (!id.trim()) return <Navigate to="/settings" replace />;
  return <Navigate to={commonConfigLegacyRedirectPath(id)} replace />;
}

function AiHistoryRedirect() {
  const location = useLocation();
  return <Navigate to={{ pathname: "/ai/session", search: canonicalSessionSearch(location.search), hash: location.hash }} state={location.state} replace />;
}

/** 旧治理入口按原 tab 迁至各独立页面，保留 Bot 和群范围。 */
function AiLegacyGovernanceRedirect() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const tab = params.get("tab");
  params.delete("tab");
  if (tab === "people") params.delete("view");
  const pathname = tab === "people" ? "/ai/people" : tab === "memory" ? "/ai/memory" : tab === "style" ? "/ai/learning" : "/ai/diagnostics";
  return <Navigate to={{ pathname, search: params.toString(), hash: location.hash }} state={location.state} replace />;
}

function AiMemoryEntry() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  if (params.get("view") === "people") {
    params.delete("view");
    return <Navigate to={{ pathname: "/ai/people", search: params.toString(), hash: location.hash }} state={location.state} replace />;
  }
  return <AiGrowthWorkspace kind="memory" />;
}

function AiLegacyLearningRedirect() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  params.delete("tab");
  return <Navigate to={{ pathname: "/ai/learning", search: params.toString(), hash: location.hash }} state={location.state} replace />;
}

function AiTasksRedirect() {
  const location = useLocation();
  return <Navigate to={`/tasks${location.search}${location.hash}`} state={location.state} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <Suspense fallback={<ConsolePageSkeleton panels={1} />}>
            <LoginPage />
          </Suspense>
        }
      />
      <Route
        path="/"
        element={
          <ConsoleSetupGuard>
            <Suspense fallback={<ConsolePageSkeleton panels={3} />}>
              <AppShell />
            </Suspense>
          </ConsoleSetupGuard>
        }
      >
        <Route index element={<HomePage />} />
        <Route path="charts" element={<ChartsPage />} />
        <Route path="repeater" element={<RepeaterPage />} />
        <Route path="tasks" element={<TasksWorkspacePage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="logs" element={<LogsPage />} />
        <Route path="log-errors" element={<LogErrorsPage />} />
        <Route path="instances" element={<InstancesPage />} />
        <Route path="protocol" element={<ProtocolPage />}>
          <Route index element={<ProtocolAccountsTab />} />
          <Route path="*" element={<Navigate to="/protocol" replace />} />
        </Route>
        <Route path="plugins" element={<PluginsPage />} />
        <Route path="plugins/pb_protocol" element={<Navigate to="/instances" replace />} />
        <Route path="plugins/:name" element={<PluginsPage />} />
        <Route path="plugin-store" element={<PluginStorePage />} />
        <Route path="friends-groups" element={<FriendsGroupsPage />} />
        <Route path="friends" element={<Navigate to="/friends-groups" replace />} />
        <Route path="groups" element={<Navigate to="/friends-groups" replace />} />
        <Route path="database" element={<DatabasePage />} />
        <Route path="blacklist" element={<BlacklistPage />} />
        <Route path="inbound-filter" element={<InboundFilterPage />} />
        <Route path="database/backups" element={<DatabaseBackupsPage />} />
        <Route path="files" element={<FileManagerPage />} />
        <Route path="data-packs" element={<DataPacksPage />} />
        <Route path="community" element={<CommunityPage />} />
        <Route path="community-gallery" element={<CommunityGalleryPage />} />
        <Route path="corpus-config" element={<Navigate to="/plugins/pb_core" replace />} />
        <Route path="community-stats-config" element={<Navigate to="/plugins/pb_stats" replace />} />
        <Route path="common-config" element={<CommonConfigLegacyRedirect />} />
        <Route path="common-config/:sectionId" element={<CommonConfigLegacyRedirect fromPathParam />} />
        <Route path="preferences" element={<PreferencesPage />} />
        <Route path="setup" element={<SetupWizardPage />} />
        <Route path="security" element={<Navigate to="/preferences#console-password" replace />} />
        <Route path="update" element={<UpdatePage />} />
        <Route path="media" element={<MediaPage />} />
        <Route path="ai" element={<AiLayout />}>
          <Route path="governance" element={<AiLegacyGovernanceRedirect />} />
          <Route path="diagnostics" element={<AiGovernancePage />} />
          <Route path="sticker-labels" element={<AiStickerLabelsPage />} />
          <Route path="learning" element={<AiGrowthWorkspace kind="learning" />} />
          <Route path="memory" element={<AiMemoryEntry />} />
          <Route path="people" element={<AiGrowthWorkspace kind="people" />} />
          <Route path="persona" element={<AiLegacyLearningRedirect />} />
          <Route element={<AiObservationLayout />}>
            <Route index element={<Navigate to={AI_OBSERVATION_DEFAULT_PATH} replace />} />
            <Route path="home" element={<Navigate to={AI_OBSERVATION_DEFAULT_PATH} replace />} />
            <Route path="overview" element={<AiStatisticsPage view="overview" />} />
            <Route path="statistics" element={<AiStatisticsPage view="usage" />} />
            <Route path="session" element={<AiHistoryPage />} />
            <Route path="history" element={<AiHistoryRedirect />} />
            <Route path="tools" element={<AiToolsPage />} />
            <Route path="tasks" element={<AiTasksRedirect />} />
            <Route path="logs" element={<AiLogsPage />} />
          </Route>
          <Route path="config" element={<Navigate to="provider" replace />} />
          <Route path="config/:section" element={<AiConfigPage />} />
          <Route path="wizard" element={<Navigate to={AI_OBSERVATION_DEFAULT_PATH} replace />} />
          <Route path="*" element={<Navigate to={AI_OBSERVATION_DEFAULT_PATH} replace />} />
        </Route>
        <Route path="*" element={<RouteRecoveryPage kind="not-found" />} />
      </Route>
    </Routes>
  );
}
