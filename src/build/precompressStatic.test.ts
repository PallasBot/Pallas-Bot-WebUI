import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { expect, it } from "vitest";
import { precompressDist } from "./precompressStatic";

it("keeps original files and makes deterministic, smaller text variants only", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "pallas-precompress-test-"));
  try {
    const assets = path.join(root, "assets");
    await mkdir(assets);
    const script = path.join(assets, "chunk-01234567.js");
    const source = Buffer.from("export const greeting = 'hello, Pallas';\n".repeat(500));
    await writeFile(script, source);
    await writeFile(path.join(assets, "already-compressed.woff2"), source);
    await writeFile(path.join(root, "console-version.json"), source);
    const small = path.join(root, "small.css");
    await writeFile(small, ".root { color: blue; }");
    await writeFile(small + ".br", "stale sidecar from a larger previous build");

    expect(await precompressDist(root)).toBe(2);
    const [gzip, brotli] = await Promise.all([readFile(script + ".gz"), readFile(script + ".br")]);
    expect(await readFile(script)).toEqual(source);
    expect(gunzipSync(gzip)).toEqual(source);
    expect(brotliDecompressSync(brotli)).toEqual(source);
    expect(gzip.byteLength).toBeLessThan(source.byteLength);
    expect(brotli.byteLength).toBeLessThan(source.byteLength);
    expect((await readdir(assets)).sort()).toEqual([
      "already-compressed.woff2", "chunk-01234567.js", "chunk-01234567.js.br", "chunk-01234567.js.gz",
    ]);
    expect((await readdir(root)).sort()).toEqual(["assets", "console-version.json", "small.css"]);

    expect(await precompressDist(root)).toBe(2);
    expect(await readFile(script + ".gz")).toEqual(gzip);
    expect(await readFile(script + ".br")).toEqual(brotli);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
