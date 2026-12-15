import { NextRequest, NextResponse } from "next/server"
import { isA2uEnabled } from "@/lib/a2u-gate"
import { bearerToken, sendWelcomeGift, welcomeGiftStatus } from "@/lib/a2u"
import { handleRouteError } from "@/lib/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function hidden() {
  return new NextResponse(null, { status: 404 })
}

export async function GET(request: NextRequest) {
  if (!isA2uEnabled()) return hidden()
  try {
    const status = await welcomeGiftStatus(bearerToken(request))
    return NextResponse.json(status)
  } catch (error) {
    return handleRouteError(error)
  }
}

export async function POST(request: NextRequest) {
  if (!isA2uEnabled()) return hidden()
  try {
    const result = await sendWelcomeGift(bearerToken(request))
    return NextResponse.json(result)
  } catch (error) {
    return handleRouteError(error)
  }
}
