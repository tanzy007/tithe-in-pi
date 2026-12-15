import { NextRequest, NextResponse } from "next/server"
import { submitRequest } from "@/lib/churches"
import { handleRouteError, readJson, readString, requestIp } from "@/lib/http"
import { hashBucket } from "@/lib/pins"
import { consumeRateLimit } from "@/lib/security"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  try {
    await consumeRateLimit([
      { action: "request", bucket: hashBucket("ip", requestIp(request)), limit: 10, windowMs: 60 * 60 * 1000 },
    ])
    const body = await readJson(request)
    await submitRequest({
      churchName: readString(body, "church_name"),
      city: readString(body, "city"),
      country: readString(body, "country"),
      website: readString(body, "website"),
      email: readString(body, "your_email"),
    })
    return NextResponse.json({ ok: true })
  } catch (error) {
    return handleRouteError(error)
  }
}
