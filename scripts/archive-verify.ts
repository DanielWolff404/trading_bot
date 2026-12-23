import { loadEnvConfig } from "@next/env";
import { inspect } from "../src/lib/archive/verify";
loadEnvConfig(process.cwd(), true);
async function main() {
  const { db } = await import("../src/lib/learning/db");
  const result = await inspect(db);
  if (!result) throw Error("Concurrent commit. Repeat audit.");
  console.log({
    stored: result.stored,
    corrupt: result.corrupt,
    fx: result.fx,
    streams: result.streams.length,
  });
  if (result.corrupt || result.fx.errors) process.exitCode = 1;
}
void main();
