import { useCallback, useLayoutEffect, useRef } from "react";
import type { AiConfigSaveState, AiConfigSaveStateHandler } from "./aiConfigSaveState";

/** Keep the registered callback stable while invoking the currently rendered editor's save. */
export default function useAiConfigSaveRegistration(onSaveState: AiConfigSaveStateHandler | undefined, state: AiConfigSaveState) {
  const saveRef = useRef(state.save);
  saveRef.current = state.save;
  const save = useCallback(() => saveRef.current(), []);
  const { dirty, saving, label } = state;
  useLayoutEffect(() => { onSaveState?.({ dirty, saving, label, save }); }, [onSaveState, dirty, saving, label, save]);
  useLayoutEffect(() => () => onSaveState?.(null), [onSaveState]);
}
