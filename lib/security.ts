import { getServiceSupabase } from "@/lib/supabase-admin"
import { HttpError } from "@/lib/http"

type Limit = {
  action: string
  bucket: string
  limit: number
  windowMs: number
}

async function countEvents(check: Limit): Promise<number> {
  const since = new Date(Date.now() - check.windowMs).toISOString()
  const { count, error } = await getServiceSupabase()
    .from("security_events")
    .select("id", { count: "exact", head: true })
    .eq("action", check.action)
    .eq("bucket_key", check.bucket)
    .gte("created_at", since)

  if (error) {
    console.error("rate limit count failed", error.code)
    throw new HttpError(503, "Please try again in a moment.")
  }
  return count ?? 0
}

export async function assertWithinRateLimit(checks: Limit[]) {
  for (const check of checks) {
    const count = await countEvents(check)
    if (count >= check.limit) {
      throw new HttpError(429, "Too many attempts. Please wait and try again.")
    }
  }
}

export async function recordRateLimit(checks: { action: string; bucket: string }[]) {
  const { error } = await getServiceSupabase()
    .from("security_events")
    .insert(checks.map((check) => ({ action: check.action, bucket_key: check.bucket })))

  if (error) {
    console.error("rate limit insert failed", error.code)
    throw new HttpError(503, "Please try again in a moment.")
  }

  if (Math.random() < 0.02) {
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
    await getServiceSupabase().from("security_events").delete().lt("created_at", cutoff)
  }
}

/** Count this attempt against the limit, then record it. */
export async function consumeRateLimit(checks: Limit[]) {
  await assertWithinRateLimit(checks)
  await recordRateLimit(checks)
}
