/** Compact git-describe notation for the dashboard; keep unknown tags and prereleases intact. */
export function dashboardVersionDisplay(
  value: string | null | undefined,
  options: { commit?: string; development?: boolean; dirty?: boolean } = {},
) {
  const raw = value?.trim() || "—";
  const git = raw.match(/^(.+)-(\d+)-g([0-9a-f]{6,40})(-dirty)?$/i);
  const explicitCommit = options.commit?.trim().match(/^[0-9a-f]{6,40}$/i)?.[0];
  const version = git?.[1] ?? raw;
  const hash = (git?.[3] ?? (options.development ? explicitCommit : undefined))?.slice(0, 6);
  const dirty = Boolean(git?.[4] || options.dirty);
  const development = Boolean(git || options.development);
  return {
    raw,
    version,
    hash,
    dirty,
    development,
  };
}
