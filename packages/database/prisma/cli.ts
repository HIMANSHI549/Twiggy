import { spawnSync } from "node:child_process";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config({ path: path.resolve(process.cwd(), "../../.env") });

const result = spawnSync("prisma", process.argv.slice(2), {
  stdio: "inherit",
  env: process.env,
  shell: process.platform === "win32",
});

if (result.error) {
  console.error("Could not start Prisma CLI.", result.error);
  process.exitCode = 1;
} else {
  process.exitCode = result.status ?? 1;
}
