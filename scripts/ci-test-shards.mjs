/**
 * Deterministic longest-processing-time assignment. The discovery set is always
 * supplied by Vitest; the checked-in snapshot is a weight hint, never a list of
 * tests to run. New files receive a conservative weight.
 */
export function estimateFileMs(path, timings) {
  const measured = timings[path];
  return 500 + (Number.isFinite(measured) && measured >= 0 ? measured : 1000);
}

export function planTestShards(files, count, timings) {
  if (!Number.isInteger(count) || count < 1) throw new Error("Invalid shard count");
  const seen = new Set();
  const ranked = files.map(file => {
    if (seen.has(file.id)) throw new Error(`Duplicate test specification: ${file.id}`);
    seen.add(file.id);
    return { file, weight: estimateFileMs(file.path, timings) };
  }).sort((a, b) => b.weight - a.weight || (a.file.id < b.file.id ? -1 : a.file.id > b.file.id ? 1 : 0));
  const shards = Array.from({ length: count }, () => ({ files: [], estimatedMs: 0 }));
  for (const { file, weight } of ranked) {
    const target = shards.reduce((lightest, shard) =>
      shard.estimatedMs < lightest.estimatedMs ? shard : lightest);
    target.files.push(file);
    target.estimatedMs += weight;
  }
  return shards;
}
