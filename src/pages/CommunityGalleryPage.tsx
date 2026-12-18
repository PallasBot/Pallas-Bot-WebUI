import { Navigate, useLocation } from "react-router-dom";

/** Keep previously shared standalone links working in the consolidated workspace. */
export default function CommunityGalleryLegacyRedirect() {
  const location = useLocation();
  return <Navigate to={{ pathname: "/community", search: location.search, hash: "#community-gallery" }}
    state={location.state} replace />;
}
