import { NextRequest, NextResponse } from "next/server"
import { guardPinAttempt, requireActivePin, toOnboardingChurch } from "@/lib/churches"
import { handleRouteError, readJson, readString, requestIp } from "@/lib/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  try {
    await guardPinAttempt(requestIp(request))
    const body = await readJson(request)
    const church = await requireActivePin(readString(body, "pin"))
    return NextResponse.json({ church: toOnboardingChurch(church) })
  } catch (error) {
    return handleRouteError(error)
  }
}
