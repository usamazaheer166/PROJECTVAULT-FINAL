import { spawnSync } from "node:child_process";

const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54399",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "anon-test-key",
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || "service-role-test-key",
};

const isWin = process.platform === "win32";
const build = spawnSync(isWin ? "npx.cmd" : "npx", ["next", "build"], { stdio: "inherit", env, shell: isWin });
if (build.status !== 0) process.exit(build.status ?? 1);

const test = spawnSync(process.execPath, ["--test", "tests/integration.test.mjs"], { stdio: "inherit", env });
process.exit(test.status ?? 1);
