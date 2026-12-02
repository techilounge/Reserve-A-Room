import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { canViewHelpScreenshot } from "./access";
import { helpScreenshots } from "./screenshots";

export async function helpImageResponse(name: string, planId?: string) {
  const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
  if (!helpScreenshots.has(name) || !await canViewHelpScreenshot(name, planId)) {
    return new Response(null, { status: 404, headers });
  }
  const image = await readFile(join(process.cwd(), "assets", "help", `${name}.webp`)).catch(() => null);
  if (!image) return new Response(null, { status: 404, headers });
  return new Response(new Uint8Array(image), { headers: { ...headers, "Content-Type": "image/webp" } });
}
