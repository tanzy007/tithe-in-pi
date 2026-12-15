import { NextRequest, NextResponse } from "next/server"
import { resendForEmail } from "@/lib/churches"
import { handleRouteError, normalizeEmail, readJson, readString, requestIp } from "@/lib/http"
import { hashBucket } from "@/lib/pins"
import { consumeRateLimit } from "@/lib/security"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const GENERIC = {
  ok: true,
  message: "If that email is on a listing, we sent a message. Check your inbox and spam folder.",
}

export async function POST(request: NextRequest) {
  try {
    const body = await readJson(request)
    const email = normalizeEmail(readString(body, "email"))
    const ip = requestIp(request)
    await consumeRateLimit([
      { action: "pin-email", bucket: hashBucket("email", email), limit: 3, windowMs: 60 * 60 * 1000 },
      { action: "pin-email", bucket: hashBucket("ip", ip), limit: 8, windowMs: 60 * 60 * 1000 },
    ])
    await resendForEmail(email)
    return NextResponse.json(GENERIC)
  } catch (error) {
    return handleRouteError(error)
  }
}
