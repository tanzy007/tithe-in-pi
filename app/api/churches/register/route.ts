import { NextRequest, NextResponse } from "next/server"
import { registerChurch } from "@/lib/churches"
import { handleRouteError, readJson, readString, requestIp } from "@/lib/http"
import { hashBucket } from "@/lib/pins"
import { consumeRateLimit } from "@/lib/security"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  try {
    const ip = requestIp(request)
    await consumeRateLimit([
      { action: "register", bucket: hashBucket("ip", ip), limit: 5, windowMs: 60 * 60 * 1000 },
    ])
    const body = await readJson(request)
    const result = await registerChurch({
      name: readString(body, "name"),
      denomination: readString(body, "denomination"),
      city: readString(body, "city"),
      country: readString(body, "country"),
      website: readString(body, "website"),
      email: readString(body, "email"),
      description: readString(body, "description"),
    })
    return NextResponse.json({ ok: true, emailSent: result.emailed })
  } catch (error) {
    return handleRouteError(error)
  }
}
