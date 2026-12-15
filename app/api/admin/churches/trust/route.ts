import { NextRequest, NextResponse } from "next/server"
import { requireAdmin } from "@/lib/admin-auth"
import { setAdminTrust } from "@/lib/churches"
import { handleRouteError, readJson, readString } from "@/lib/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request)
  if (denied) return denied
  try {
    const body = await readJson(request)
    await setAdminTrust(readString(body, "id"), readString(body, "trust_level"))
    return NextResponse.json({ ok: true })
  } catch (error) {
    return handleRouteError(error)
  }
}
