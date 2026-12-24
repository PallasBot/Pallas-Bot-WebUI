import assert from "node:assert/strict";
import test from "node:test";
import timings from "./ci-test-timings.json" with { type: "json" };
import { estimateFileMs, planTestShards } from "./ci-test-shards.mjs";

test("partitions the current discovery exactly once, including new tests", () => {
  const files = [
    { id: "src/A", path: "src/A" },
    { id: "src/B", path: "src/B" },
    { id: "new", path: "new" },
    { id: "src/A second project", path: "src/A" },
  ];
  const weights = { "src/A": 3000, "src/B": 20, removed: 99999 };
  const shards = planTestShards(files, 2, weights);
  assert.deepEqual(shards.flatMap(s => s.files.map(f => f.id)).sort(), files.map(f => f.id).sort());
  assert.ok(shards.every(s => s.files.length > 0));
  assert.deepEqual(planTestShards([...files].reverse(), 2, weights), shards);
  assert.equal(estimateFileMs("new", weights), 1500);
  assert.equal(estimateFileMs("src/B", weights), 520);
});

test("balances the measured slow files instead of assigning a fixed file count", () => {
  const paths = Object.keys(timings.fileMs);
  const files = paths.map(path => ({ id: path, path }));
  const shards = planTestShards(files, 2, timings.fileMs);
  assert.equal(shards[0].files.length + shards[1].files.length, paths.length);
  assert.ok(Math.abs(shards[0].estimatedMs - shards[1].estimatedMs) < 2000);
  const ids = shards.flatMap(s => s.files.map(f => f.id));
  assert.equal(new Set(ids).size, paths.length);
});

test("rejects invalid plans rather than silently dropping specifications", () => {
  assert.throws(() => planTestShards([], 0, {}), /Invalid shard count/);
  const file = { id: "src/A", path: "src/A" };
  assert.throws(() => planTestShards([file, file], 2, {}), /Duplicate test specification/);
});

test("timing refresh requires successful complete reports and rejects duplicate files", async () => {
  const { buildFileTimings } = await import("./update-ci-test-timings.mjs");
  const root = process.cwd();
  const files = ["src/A", "src/B"].map(path => ({ file: `${root}/${path}` }));
  const report = (file, ms, success = true) => ({
    success, testResults: [{ name: file.file, startTime: 100, endTime: 100 + ms, status: "passed" }],
  });
  const a = report(files[0], 900);
  const b = report(files[1], 20);
  assert.deepEqual(buildFileTimings(root, files, [b, a]), { "src/A": 900, "src/B": 20 });
  assert.throws(() => buildFileTimings(root, files, [a]), /Incomplete report/);
  assert.throws(() => buildFileTimings(root, files, [a, a]), /duplicate test/);
  assert.throws(() => buildFileTimings(root, files, [a, report(files[1], 20, false)]), /failed test report/);
});

test("Vitest's real discovery is covered by both configured shards", async () => {
  const { BaseSequencer, createVitest } = await import("vitest/node");
  const ids = specs => specs.map(spec => spec.taskId).sort();
  let full;
  const parts = [];
  for (const shard of [undefined, "1/2", "2/2"]) {
    const ctx = await createVitest("test", { root: process.cwd(), run: true, watch: false, shard });
    try {
      const specs = await ctx.globTestSpecifications();
      const sequencer = new ctx.config.sequence.sequencer(ctx);
      if (!shard) {
        full = ids(specs);
        const original = new BaseSequencer(ctx);
        assert.deepEqual((await sequencer.sort(specs)).map(spec => spec.taskId),
          (await original.sort(specs)).map(spec => spec.taskId));
      } else {
        parts.push(ids(await sequencer.shard(specs)));
      }
    } finally {
      await ctx.close();
    }
  }
  assert.ok(full.length > 0 && parts.every(part => part.length > 0));
  const combined = parts.flat();
  assert.equal(new Set(combined).size, full.length);
  assert.deepEqual(combined.sort(), full);
});
