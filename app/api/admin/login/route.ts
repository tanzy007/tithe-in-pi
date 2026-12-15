import { NextRequest, NextResponse } from "next/server"
import { adminBucket, adminPasswordMatches, issueAdminToken, setAdminCookie } from "@/lib/admin-auth"
import { handleRouteError, HttpError, readJson, requestIp } from "@/lib/http"
import { assertWithinRateLimit, recordRateLimit } from "@/lib/security"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  try {
    if (!process.env.ADMIN_SECRET || process.env.ADMIN_SECRET.length < 12) {
      throw new HttpError(503, "Admin sign-in is not configured.")
    }

    const body = await readJson(request)
    const password = typeof body.password === "string" ? body.password : ""
    if (!password || password.length > 200) {
      throw new HttpError(401, "Incorrect password.")
    }

    const bucket = adminBucket(requestIp(request))
    const limit = { action: "admin-login", bucket, limit: 8, windowMs: 15 * 60 * 1000 }
    await assertWithinRateLimit([limit])

    const matches = adminPasswordMatches(password)
    if (!matches) {
      await recordRateLimit([{ action: "admin-login", bucket }])
      throw new HttpError(401, "Incorrect password.")
    }

    const response = NextResponse.json({ ok: true })
    setAdminCookie(response, issueAdminToken())
    return response
  } catch (error) {
    return handleRouteError(error)
  }
}
