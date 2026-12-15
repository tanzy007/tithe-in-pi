import { NextRequest, NextResponse } from "next/server"
import { guardPinAttempt, requireActivePin, saveProfile } from "@/lib/churches"
import { handleRouteError, readJson, readString, requestIp } from "@/lib/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  try {
    await guardPinAttempt(requestIp(request))
    const body = await readJson(request)
    const church = await requireActivePin(readString(body, "pin"))
    const updated = await saveProfile(church, {
      leaderName: readString(body, "leaderName"),
      leaderTitle: readString(body, "leaderTitle"),
      charityNumber: readString(body, "charityNumber"),
      physicalAddress: readString(body, "physicalAddress"),
    })
    return NextResponse.json({ church: updated })
  } catch (error) {
    return handleRouteError(error)
  }
}
