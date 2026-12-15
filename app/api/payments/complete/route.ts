import { NextRequest, NextResponse } from "next/server"
import { handleRouteError, readJson, readString } from "@/lib/http"
import { completeSupportPayment } from "@/lib/pi-payments"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  try {
    const body = await readJson(request)
    const result = await completeSupportPayment(readString(body, "paymentId"), readString(body, "txid"))
    return NextResponse.json(result)
  } catch (error) {
    return handleRouteError(error)
  }
}
