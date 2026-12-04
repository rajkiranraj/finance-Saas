import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const next = fileURLToPath(new URL("node_modules/next/dist/bin/next", root));
const build = spawnSync(process.execPath, [next, "build"], { cwd: root, stdio: "inherit" });

// Next copies dotenv files into its standalone output. Deployments inject runtime settings separately.
for (const name of [".env", ".env.production"]) {
  rmSync(new URL(".next/standalone/" + name, root), { force: true });
}

if (build.error) throw build.error;
process.exitCode = build.status ?? 1;
