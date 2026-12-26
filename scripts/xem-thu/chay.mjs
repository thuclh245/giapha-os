import { spawn } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
import { accounts } from "./du-lieu.mjs";
import { listen, url, key } from "./may-chu.mjs";

if (process.env.NODE_ENV === "production")
  throw new Error("Chỉ chạy xem thử trên máy phát triển.");
// npm run xem-thu           họ Nguyễn hư cấu
// npm run xem-thu -- ho     gia phả trong data/giapha-converted.json
const ho = process.argv.includes("ho");
if (ho) process.env.XEM_THU = "ho";
const server = listen();
await once(server, "listening");
const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const child = spawn(
  process.execPath,
  [next, "dev", "-p", "3100", "-H", "127.0.0.1"],
  {
    cwd: new URL("../../", import.meta.url),
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_OPTIONS: [
        process.env.NODE_OPTIONS,
        typeof WebSocket === "undefined" ? "--experimental-websocket" : "",
      ]
        .filter(Boolean)
        .join(" "),
      NODE_ENV: "development",
      NEXT_PUBLIC_SUPABASE_URL: url,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: key,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: key,
      EXAMPLE_EMAIL: accounts.admin.email,
      EXAMPLE_PASSWORD: accounts.admin.password,
      // Bỏ trống thì Next lấy SITE_NAME trong .env.local của gia đình.
      ...(ho ? {} : { SITE_NAME: "Gia phả họ Nguyễn" }),
    },
  },
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => child.kill(signal));
child.once("close", (code) => {
  server.close();
  server.closeAllConnections();
  process.exitCode = code ?? 0;
});
