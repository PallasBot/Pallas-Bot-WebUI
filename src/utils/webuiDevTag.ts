export function isWebuiDevTag(value: string | null | undefined): boolean {
  return /^dev-[0-9a-f]{40}$/.test(value?.trim() ?? "");
}

/** A downloadable development build keeps the full tag in requests, not in tight labels. */
export function shortenWebuiDevTag(value: string): string {
  return isWebuiDevTag(value) ? value.trim().slice(0, 11) : value;
}
