import { relative } from "node:path";
import { BaseSequencer } from "vitest/node";
import timings from "./ci-test-timings.json" with { type: "json" };
import { planTestShards } from "./ci-test-shards.mjs";

export default class CiTestSequencer extends BaseSequencer {
  file(spec) {
    const path = relative(this.ctx.config.root, spec.moduleId).replaceAll("\\", "/");
    const id = JSON.stringify([spec.project.name, spec.pool, path]);
    return { path, id, spec };
  }

  async shard(specs) {
    const { index, count } = this.ctx.config.shard;
    // Each matrix job discovers every spec, and computes the same partition
    // from the same checked-out snapshot, even when a failed shard is rerun.
    const shards = planTestShards(specs.map(spec => this.file(spec)), count, timings.fileMs);
    const selected = shards[index - 1];
    console.log(`CI shard ${index}/${count}: ${selected.files.length}/${specs.length} specs, historical estimate ${selected.estimatedMs}ms (aggregate work, not wall time)`);
    // Preserve discovery order within a shard. BaseSequencer still handles
    // normal Vitest ordering and unsharded runs exactly as before.
    const ids = new Set(selected.files.map(file => file.id));
    return specs.filter(spec => ids.has(this.file(spec).id));
  }
}
