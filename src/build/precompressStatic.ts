import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";
import type { Plugin } from "vite";

// Match the Bot server's allowlist; already-compressed images/fonts stay unchanged.
const TEXT_ASSETS = new Set([".js", ".mjs", ".cjs", ".css", ".html", ".htm", ".json", ".svg", ".txt", ".xml", ".wasm", ".map", ".webmanifest"]);
const MUTABLE_METADATA = new Set(["console-version.json", "release-manifest.json"]);
const MIN_BYTES = 1024;
const gzipAsync = promisify(gzip);
const brotliAsync = promisify(brotliCompress);

async function buildFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await buildFiles(full));
    else if (entry.isFile() && !MUTABLE_METADATA.has(entry.name) && TEXT_ASSETS.has(path.extname(entry.name).toLowerCase())) {
      files.push(full);
    }
  }
  return files;
}

export async function precompressDist(directory: string) {
  const assets = await buildFiles(directory);
  let next = 0;
  let variants = 0;
  const worker = async () => {
    for (;;) {
      const file = assets[next++];
      if (!file) return;
      const input = await readFile(file);
      if (input.length < MIN_BYTES) {
        await Promise.all([".br", ".gz"].map((suffix) => rm(file + suffix, { force: true })));
        continue;
      }
      const brotli = await brotliAsync(input, { params: {
        [constants.BROTLI_PARAM_QUALITY]: 9,
        [constants.BROTLI_PARAM_SIZE_HINT]: input.length,
      } });
      const gz = await gzipAsync(input, { level: 9 });
      for (const [suffix, data] of [[".br", brotli], [".gz", gz]] as const) {
        if (data.length < input.length) {
          await writeFile(file + suffix, data);
          variants++;
        } else {
          await rm(file + suffix, { force: true });
        }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, assets.length) }, worker));
  return variants;
}

export function precompressStatic(): Plugin {
  let outDir: string;
  return {
    name: "pallas-precompress-static",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    writeBundle: {
      order: "post",
      sequential: true,
      async handler() {
        const variants = await precompressDist(outDir);
        this.info(`Wrote ${variants} Brotli/Gzip static variants; original assets retained.`);
      },
    },
  };
}
