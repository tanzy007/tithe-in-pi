import { readFile } from "fs/promises"
import path from "path"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

export async function GET() {
  const html = await readFile(path.join(process.cwd(), "tithe-adminv1.001.html"), "utf8")
  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
