import { useSyncExternalStore } from "react";
import { readUiPreferencesSync, subscribeUiPreferencesSync } from "@/theme/uiPreferencesSync";

export function useUiPreferencesSync() {
  return useSyncExternalStore(subscribeUiPreferencesSync, readUiPreferencesSync, readUiPreferencesSync);
}
