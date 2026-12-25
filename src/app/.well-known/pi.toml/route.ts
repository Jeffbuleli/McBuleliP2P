import { readFile } from "node:fs/promises";
import path from "node:path";

/** Pi Wallet token discovery — must be text/plain over HTTPS on home domain. */
export async function GET() {
  const file = path.join(process.cwd(), "content", "pi-token", "pi.toml");
  const raw = await readFile(file, "utf8");
  const body = raw
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("#"))
    .join("\n")
    .trim();
  return new Response(`${body}\n`, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      "Access-Control-Allow-Origin": "*",
    },
  });
}