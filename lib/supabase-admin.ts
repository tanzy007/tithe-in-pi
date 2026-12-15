import { createClient, type SupabaseClient } from "@supabase/supabase-js"

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://olfuqxvmcbuohdyyuvyh.supabase.co"

function assertServiceRoleKey(key: string) {
  const payload = key.split(".")[1]
  if (!payload) return
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      role?: string
    }
    if (claims.role && claims.role !== "service_role") {
      throw new Error("SUPABASE_SERVICE_ROLE_KEY must be the service role key")
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes("service role")) {
      throw error
    }
  }
}

let client: SupabaseClient | null = null

/** Server-only Supabase client. Never import this from a client component. */
export function getServiceSupabase() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured")
  }
  assertServiceRoleKey(key)
  if (!client) {
    client = createClient(SUPABASE_URL, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    })
  }
  return client
}
