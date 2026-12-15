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
    const supabase = getServiceSupabase()
    const { data, error } = await supabase
      .from("church_reports")
      .select("id, church_id, reason, details, reporter_email, created_at")
      .order("created_at", { ascending: false })
    if (error) {
      console.error("report list failed", error.code)
      throw new HttpError(500, "Could not load reports.")
    }
    const reports = data || []
    const ids = [...new Set(reports.map((report) => report.church_id).filter(Boolean))]
    const names = new Map<string, string>()
    if (ids.length > 0) {
      const { data: churches, error: churchError } = await supabase
        .from("churches")
        .select("id, name")
        .in("id", ids)
      if (churchError) {
        console.error("report church lookup failed", churchError.code)
      } else {
        for (const church of churches || []) names.set(church.id, church.name)
      }
    }
    return NextResponse.json({
      reports: reports.map((report) => ({
        id: report.id,
        church_id: report.church_id,
        church_name: names.get(report.church_id) || "Unknown church",
        reason: report.reason,
        details: report.details,
        reporter_email: report.reporter_email,
        created_at: report.created_at,
      })),
    })
  } catch (error) {
    return handleRouteError(error)
  }
}
