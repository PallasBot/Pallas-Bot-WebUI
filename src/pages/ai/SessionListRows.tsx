import type { LlmHistorySessionSummary } from "@/api/pallasTypes";
import { cn } from "@/lib/utils";
import { PeerPlaceholderAvatar, sessionTitle, sessionPreview, sessionPlaceLabel, sessionFullTitle, relativeTime } from "./sessionPresentation";

export default function SessionListRows({ filteredSessions, selectedKey, onSelect }: {
  filteredSessions: LlmHistorySessionSummary[];
  selectedKey: string | null;
  onSelect: (key: string, button: HTMLButtonElement) => void;
}) {
  return (
              <div className="space-y-1 p-1.5">
                {filteredSessions.map((s) => {
                  const active = s.session_key === selectedKey;
                  return (
                    <button
                      key={s.session_key}
                      type="button"
                      title={sessionFullTitle(s)}
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "console-control relative w-full rounded-pallas-md border px-2.5 py-2.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                        active ? "border-primary/25 bg-primary/10" : "border-transparent hover:bg-muted/65",
                      )}
                      onClick={(event) => onSelect(s.session_key, event.currentTarget)}
                    >
                      <div className="flex items-start gap-2.5">
                        <PeerPlaceholderAvatar className="mt-0.5 size-8 sm:size-9" kind={s.group_id ? "group" : "private"} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="min-w-0 truncate text-[13px] font-semibold leading-none tracking-tight">
                              {sessionTitle(s)}
                            </span>
                            <span className="ml-auto shrink-0 text-[10px] tabular-nums text-muted-foreground">
                              {relativeTime(s.last_created_at)}
                            </span>
                          </div>
                          <p className="mt-1.5 truncate text-[12.5px] leading-snug text-pallas-foreground/80">
                            {sessionPreview(s)}
                          </p>
                          <div className="mt-1.5 flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
                            <span>{sessionPlaceLabel(s)}</span>
                            <span aria-hidden>·</span>
                            <span className="tabular-nums">{s.turn_count ?? 0} 轮</span>
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
  );
}
