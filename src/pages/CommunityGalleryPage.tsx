import { Navigate, useLocation } from "react-router-dom";

/** Keep previously shared standalone links working after community submissions close. */
export default function CommunityGalleryLegacyRedirect() {
  const location = useLocation();
  return <Navigate to={{ pathname: "/community", search: location.search, hash: "#community-deploy" }}
    state={location.state} replace />;
}
