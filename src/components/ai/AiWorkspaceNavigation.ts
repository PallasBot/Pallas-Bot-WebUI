import { createContext, useContext } from "react";
import { useLocation } from "react-router-dom";
import { aiWorkspaceLink } from "@/config/aiWorkspaceNav";

/** In-memory fallback across global pages. The current scoped URL remains authoritative. */
export const AiRememberedScope = createContext("");

export function useAiWorkspaceLink() {
  const { pathname, search } = useLocation();
  const remembered = useContext(AiRememberedScope);
  return (to: string) => aiWorkspaceLink(to, pathname, search, remembered);
}
