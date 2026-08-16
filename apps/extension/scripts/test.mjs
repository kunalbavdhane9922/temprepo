import { build } from "esbuild";
import { readdir, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const testDirectory = resolve("test");
const outputDirectory = resolve(".test-dist");
const workspaceRoot = fileURLToPath(new URL("../../../", import.meta.url));
const entries = (await readdir(testDirectory))
  .filter((name) => name.endsWith(".test.ts"))
  .map((name) => resolve(testDirectory, name));

if (entries.length === 0) throw new Error("No extension test files were found.");
if (!outputDirectory.startsWith(`${resolve(".")}${sep}`)) throw new Error("Refusing to remove a test directory outside the extension package.");

await rm(outputDirectory, { recursive: true, force: true });
try {
  await build({
    entryPoints: entries,
    outdir: outputDirectory,
    bundle: true,
    platform: "node",
    format: "esm",
    target: ["node24"],
    logLevel: "info",
    alias: {
      "@adaptive-mentor/contracts": resolve(workspaceRoot, "packages/contracts/src/index.ts"),
      "@adaptive-mentor/core": resolve(workspaceRoot, "packages/core/src/index.ts")
    }
  });
  const outputFiles = entries.map((entry) => {
    const basename = entry.split(sep).at(-1);
    if (basename === undefined) throw new Error("Could not resolve a test output path.");
    return resolve(outputDirectory, basename.replace(/\.ts$/, ".js"));
  });
  const child = spawn(process.execPath, ["--test", ...outputFiles], { stdio: "inherit" });
  const [exitCode] = await once(child, "exit");
  if (exitCode !== 0) process.exitCode = exitCode ?? 1;
} finally {
  await rm(outputDirectory, { recursive: true, force: true });
}
