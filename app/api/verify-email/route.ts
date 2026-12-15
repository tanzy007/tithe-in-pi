import { NextRequest, NextResponse } from "next/server"
import { getServiceSupabase } from "@/lib/supabase-admin"
import { isUuid, sendVerification } from "@/lib/churches"
import { handleRouteError, HttpError, normalizeEmail, readJson, readString, requestIp } from "@/lib/http"
import { hashBucket } from "@/lib/pins"
import { consumeRateLimit } from "@/lib/security"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// Resend a verification link to the church's registered email only.
// The address in the request must match the stored email. It is never used
// as the recipient, so this cannot point the PIN at a different inbox.
export async function POST(request: NextRequest) {
  try {
    const body = await readJson(request)
    const churchId = readString(body, "churchId")
    const email = normalizeEmail(readString(body, "email"))
    if (!isUuid(churchId)) throw new HttpError(400, "Unknown church.")

    await consumeRateLimit([
      { action: "verify-email", bucket: hashBucket("ip", requestIp(request)), limit: 8, windowMs: 60 * 60 * 1000 },
      { action: "verify-email", bucket: hashBucket("church", churchId), limit: 5, windowMs: 60 * 60 * 1000 },
    ])

    const { data, error } = await getServiceSupabase()
      .from("churches")
      .select("id, name, email, email_normalized, email_verified")
      .eq("id", churchId)
      .maybeSingle()

    if (error) {
      console.error("verify-email lookup failed", error.code)
      throw new HttpError(500, "Could not send that email.")
    }
    if (!data) throw new HttpError(404, "Church not found.")

    const registered = (data.email_normalized || data.email || "").trim().toLowerCase()
    if (registered !== email) {
      throw new HttpError(400, "That email does not match this registration.")
    }
    if (data.email_verified) {
      return NextResponse.json({
        ok: true,
        message: "This email is already verified. Request a PIN from the onboarding page.",
      })
    }

    const emailed = await sendVerification(data.id, data.name, data.email)
    if (!emailed) throw new HttpError(500, "Could not send that email.")
    return NextResponse.json({ ok: true, message: "Verification email sent." })
  } catch (error) {
    return handleRouteError(error)
  }
}
