import { NextRequest, NextResponse } from "next/server"
import { confirmEmailToken } from "@/lib/churches"
import { escapeHtml, simplePage } from "@/lib/email"
import { handleRouteError, requestIp } from "@/lib/http"
import { hashBucket, isVerificationToken } from "@/lib/pins"
import { consumeRateLimit } from "@/lib/security"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function page(title: string, body: string, status = 200) {
  const html = simplePage(title, body)
  return new NextResponse(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, private, max-age=0",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  })
}

export async function GET(request: NextRequest) {
  try {
    await consumeRateLimit([
      {
        action: "verify-confirm",
        bucket: hashBucket("ip", requestIp(request)),
        limit: 20,
        windowMs: 60 * 60 * 1000,
      },
    ])

    const token = request.nextUrl.searchParams.get("token") || ""
    if (!isVerificationToken(token)) {
      return page("Link not valid", "<p>This verification link is invalid or has already been used.</p>", 400)
    }

    const result = await confirmEmailToken(token)
    if (result.status === "expired") {
      return page(
        "Link expired",
        "<p>This verification link has expired. On the onboarding page, enter your church email and ask for a new message.</p>",
        400
      )
    }
    if (result.status !== "verified") {
      return page("Link not valid", "<p>This verification link is invalid or has already been used.</p>", 400)
    }

    const mailed = result.emailed
      ? "We also emailed it to you."
      : "We could not email it, so keep this page until you have saved the PIN."
    return page(
      "Email verified",
      `<p>Your email for ${escapeHtml(result.churchName)} is verified.</p>
       <p>Your onboarding PIN (it expires in 7 days):</p>
       <p style="font-size: 32px; letter-spacing: 4px; font-weight: 700; text-align: center;">${escapeHtml(result.pin)}</p>
       <p>${escapeHtml(mailed)} Then open the onboarding page and enter the PIN.</p>
       <p style="text-align:center;"><a href="/onboard">Go to onboarding</a></p>`
    )
  } catch (error) {
    const response = handleRouteError(error)
    if (response.status === 429) {
      return page("Please wait", "<p>Too many attempts. Please wait and try again.</p>", 429)
    }
    return page("Something went wrong", "<p>We could not verify that link. Please try again.</p>", 500)
  }
}
