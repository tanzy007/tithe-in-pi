import { NextRequest, NextResponse } from "next/server"
import { requireAdmin } from "@/lib/admin-auth"
import { listAdminChurches } from "@/lib/churches"
import { handleRouteError } from "@/lib/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request)
  if (denied) return denied
  try {
    const churches = await listAdminChurches()
    return NextResponse.json({ churches })
  } catch (error) {
    return handleRouteError(error)
  }
}
