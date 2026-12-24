#!/usr/bin/env bash
# Report advisory timing budgets without masking command failures.
set -u
label=$1
budget=$2
shift 2
start=$SECONDS
"$@"
status=$?
elapsed=$((SECONDS - start))
printf '%s: %ss (advisory budget %ss, exit %s)\n' "$label" "$elapsed" "$budget" "$status"
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
  printf -- '- %s: **%ss** (目标 %ss，exit %s)\n' "$label" "$elapsed" "$budget" "$status" >> "$GITHUB_STEP_SUMMARY"
fi
if (( elapsed > budget )); then
  printf '::warning::%s took %ss (advisory budget %ss)\n' "$label" "$elapsed" "$budget"
fi
exit "$status"
