import { useRef, useState, type ChangeEvent, type CompositionEvent, type KeyboardEvent, type InputHTMLAttributes } from "react";

/** IME preedit stays local; only confirmed text reaches filters, routing and persistent forms. */
export function useImeDraft() {
  const [draft, setDraft] = useState<string | null>(null);
  const composing = useRef(false);
  const lastCommit = useRef<string | null>(null);

  function start(value: string) {
    composing.current = true;
    lastCommit.current = null;
    setDraft(value);
  }

  function change(value: string, nativeComposing = false) {
    if (composing.current || nativeComposing) {
      composing.current = true;
      setDraft(value);
      return false;
    }
    const duplicate = lastCommit.current === value;
    lastCommit.current = null;
    return !duplicate;
  }

  function end(value: string) {
    if (!composing.current) return false;
    composing.current = false;
    lastCommit.current = value;
    setDraft(null);
    return true;
  }

  function handlesKey(event: KeyboardEvent) {
    if (!composing.current && !event.nativeEvent.isComposing && event.keyCode !== 229) return false;
    // Do not preventDefault: the native IME still needs Enter, Escape and arrow keys.
    event.stopPropagation();
    return true;
  }

  return { draft, start, change, end, handlesKey };
}

type TextField = HTMLInputElement | HTMLTextAreaElement;
type FieldProps<T extends TextField> = Pick<
  InputHTMLAttributes<T>,
  "value" | "onChange" | "onCompositionStart" | "onCompositionEnd" | "onKeyDown"
>;

export function useImeTextField<T extends TextField>(props: FieldProps<T>, textEntry = true) {
  const ime = useImeDraft();
  const controlled = textEntry && props.value != null && props.onChange != null;

  return {
    value: controlled ? ime.draft ?? props.value : props.value,
    onChange: props.onChange ? (event: ChangeEvent<T, T>) => {
      if (!controlled || ime.change(event.currentTarget.value, (event.nativeEvent as InputEvent).isComposing)) {
        props.onChange?.(event);
      }
    } : undefined,
    onCompositionStart: (event: CompositionEvent<T>) => {
      if (controlled) ime.start(event.currentTarget.value);
      props.onCompositionStart?.(event);
    },
    onCompositionEnd: (event: CompositionEvent<T>) => {
      const field = event.currentTarget;
      if (controlled && ime.end(field.value) && field.value !== String(props.value)) {
        // Preserve the usual value-bearing React event contract for controlled callers.
        props.onChange?.({ ...event, target: field, currentTarget: field });
      }
      props.onCompositionEnd?.(event);
    },
    onKeyDown: (event: KeyboardEvent<T>) => {
      if (!ime.handlesKey(event)) props.onKeyDown?.(event);
    },
  };
}
