import { build, context } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";

const watch = process.argv.includes("--watch");
const common = {
  bundle: true,
  format: "esm",
  target: ["chrome114"],
  outdir: "dist",
  sourcemap: true,
  logLevel: "info"
};

await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
await cp("manifest.json", "dist/manifest.json");

const config = {
  ...common,
  entryPoints: ["src/service-worker.ts", "src/content.ts"]
};

if (watch) {
  const builder = await context(config);
  await builder.watch();
  console.info("Watching extension source files. Load apps/extension/dist as an unpacked extension.");
} else {
  await build(config);
}
