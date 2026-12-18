import { useCallback, useEffect, useState } from "react";
import { fetchAiInstallJobSnapshot, fetchLatestAiInstallJob, openAiInstallJobEventSource, type AiInstallSnapshot } from "@/api/console";
import { fetchAiInstallJobActive } from "@/api/consoleApi";
import { getActiveJob, setActiveJob, clearActiveJob } from "@/utils/activeJobSession";

export function isActiveInstall(job?: AiInstallSnapshot | null) {
  return job?.phase === "queued" || job?.phase === "running";
}
export function useMediaInstallJob() {
  const [job, setJob] = useState<AiInstallSnapshot | null>(null);
  const [jobId, setJobId] = useState("");
  const [connected, setConnected] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const [lookingUp, setLookingUp] = useState(true);
  const [retry, setRetry] = useState(0);
  const watch = useCallback((id: string) => {
    setActiveJob("ai-install", id);
    setJobId(id);
    setJob(null);
    setLookingUp(true);
    setRetry(n => n + 1);
  }, []);
  const refresh = useCallback(() => setRetry(n => n + 1), []);
  useEffect(() => {
    let stopped = false;
    let stream: EventSource | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let known: AiInstallSnapshot | undefined;
    let readSequence = 0;
    const schedule = () => { if (!stopped) { if (timer != null) clearTimeout(timer); timer = setTimeout(() => void read(), 3000); } };
    const close = () => { stream?.close(); stream = undefined; };
    const publish = (snapshot: AiInstallSnapshot) => {
      known = snapshot;
      setJob(snapshot);
      setLookingUp(false);
      setUnknown(false);
      if (!isActiveInstall(snapshot)) {
        clearActiveJob("ai-install", snapshot.job_id);
        close();
        setConnected(false);
      } else setActiveJob("ai-install", snapshot.job_id);
    };
    const subscribe = (id: string) => {
      if (stream || stopped) return;
      try {
        const es = openAiInstallJobEventSource(id);
        stream = es;
        es.onopen = () => { if (!stopped) setConnected(true); };
        es.onmessage = ev => {
          if (stopped || stream !== es) return;
          try {
            const event = JSON.parse(ev.data);
            if (event.type === "ready") { setConnected(true); return; }
            if (event.type === "progress" && known && Number(event.ts) > Number(known.updated_at ?? 0)) {
              // SSE may replay history; never replace the persisted result from an old event.
              if (event.phase === "queued" || event.phase === "running") {
                publish({ ...known, phase: event.phase, step: event.step, message: event.message, progress_percent: event.progress_percent, updated_at: event.ts });
              }
            }
            if (event.type === "complete" || event.type === "error") {
              close(); setConnected(false);
              if (timer != null) clearTimeout(timer);
              void read();
            }
          } catch { /* Ignore malformed event; snapshot remains authoritative. */ }
        };
        es.onerror = () => {
          if (stopped || stream !== es) return;
          close(); setConnected(false);
          if (timer != null) clearTimeout(timer);
          schedule();
        };
      } catch { setConnected(false); schedule(); }
    };
    const read = async () => {
      const sequence = ++readSequence;
      try {
        let next: AiInstallSnapshot | null | undefined;
        if (jobId || known?.job_id) next = await fetchAiInstallJobSnapshot(jobId || known!.job_id);
        else {
          next = await fetchLatestAiInstallJob();
          if (next === undefined) {
            const active = await fetchAiInstallJobActive();
            const legacyId = active?.job_id || getActiveJob("ai-install")?.jobId;
            next = legacyId ? await fetchAiInstallJobSnapshot(legacyId) : null;
          }
        }
        if (stopped || sequence !== readSequence) return;
        setLookingUp(false);
        setUnknown(false);
        if (!next) { setJob(null); return; }
        if (known && Number(next.updated_at ?? 0) < Number(known.updated_at ?? 0)) { schedule(); return; }
        publish(next);
        if (isActiveInstall(next)) { subscribe(next.job_id); schedule(); }
      } catch {
        if (stopped || sequence !== readSequence) return;
        setLookingUp(false); setUnknown(true); setConnected(false);
        close(); schedule();
      }
    };
    setConnected(false);
    void read();
    return () => { stopped = true; close(); if (timer != null) clearTimeout(timer); };
  }, [jobId, retry]);
  return { job, connected, unknown, lookingUp, watch, refresh };
}
