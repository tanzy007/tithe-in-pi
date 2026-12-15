import { NextRequest, NextResponse } from "next/server"
import { submitReport } from "@/lib/churches"
import { handleRouteError, readJson, readString, requestIp } from "@/lib/http"
import { hashBucket } from "@/lib/pins"
import { consumeRateLimit } from "@/lib/security"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  try {
    await consumeRateLimit([
      { action: "report", bucket: hashBucket("ip", requestIp(request)), limit: 10, windowMs: 60 * 60 * 1000 },
    ])
    const body = await readJson(request)
    await submitReport({
      churchId: readString(body, "churchId"),
      reason: readString(body, "reason"),
      details: readString(body, "details"),
      email: readString(body, "email"),
    })
    return NextResponse.json({ ok: true })
  } catch (error) {
    return handleRouteError(error)
  }
}
