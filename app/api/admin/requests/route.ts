import { NextRequest, NextResponse } from "next/server"
import { requireAdmin } from "@/lib/admin-auth"
import { getServiceSupabase } from "@/lib/supabase-admin"
import { handleRouteError, HttpError } from "@/lib/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request)
  if (denied) return denied
  try {
    const { data, error } = await getServiceSupabase()
      .from("church_requests")
      .select("id, church_name, city, country, website, requester_email, created_at")
      .order("created_at", { ascending: false })
    if (error) {
      console.error("request list failed", error.code)
      throw new HttpError(500, "Could not load requests.")
    }
    return NextResponse.json({ requests: data || [] })
  } catch (error) {
    return handleRouteError(error)
  }
}
