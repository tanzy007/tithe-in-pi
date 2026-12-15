import { NextRequest, NextResponse } from "next/server"
import { requireAdmin } from "@/lib/admin-auth"
import { removeChurch } from "@/lib/churches"
import { handleRouteError, readJson, readString } from "@/lib/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request)
  if (denied) return denied
  try {
    const body = await readJson(request)
    await removeChurch(readString(body, "id"))
    return NextResponse.json({ ok: true })
  } catch (error) {
    return handleRouteError(error)
  }
}
