import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient } from "npm:@supabase/supabase-js@2"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  })
}

function getKey(name: string, legacyName: string) {
  const raw = Deno.env.get(name)
  if (raw) {
    try {
      const keys = JSON.parse(raw)
      if (keys.default) return keys.default as string
    } catch {
      // Continue to the legacy environment variable.
    }
  }
  const legacy = Deno.env.get(legacyName)
  if (legacy) return legacy
  throw new Error("Credencial administrativa do Supabase não configurada.")
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders })
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405)

  try {
    const authorization = req.headers.get("Authorization")
    if (!authorization?.startsWith("Bearer ")) return json({ error: "Sessão não autenticada." }, 401)

    const url = Deno.env.get("SUPABASE_URL")
    if (!url) throw new Error("SUPABASE_URL não configurada.")

    const publishableKey = getKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY")
    const secretKey = getKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY")
    const token = authorization.slice("Bearer ".length)

    const userClient = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization } },
    })
    const { data: authData, error: authError } = await userClient.auth.getUser(token)
    if (authError || !authData.user) return json({ error: "Sessão inválida ou expirada." }, 401)

    const { data: membership, error: membershipError } = await userClient
      .from("company_members")
      .select("company_id")
      .eq("user_id", authData.user.id)
      .eq("is_active", true)
      .eq("role", "admin")
      .maybeSingle()

    if (membershipError || !membership) return json({ error: "Somente um administrador ativo pode convidar usuários." }, 403)

    const payload = await req.json()
    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : ""
    const role = payload.role
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Informe um e-mail válido." }, 400)
    if (!["manager", "operator", "viewer"].includes(role)) return json({ error: "Selecione uma função válida." }, 400)

    const adminClient = createClient(url, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })

    const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email)
    if (inviteError || !inviteData.user) {
      return json({ error: inviteError?.message || "Não foi possível enviar o convite. Verifique se o e-mail já possui uma conta." }, 400)
    }

    const { error: linkError } = await adminClient.from("company_members").insert({
      company_id: membership.company_id,
      user_id: inviteData.user.id,
      role,
      is_active: true,
    })

    if (linkError) {
      await adminClient.auth.admin.deleteUser(inviteData.user.id)
      return json({ error: "O convite foi iniciado, mas não foi possível vincular o usuário à empresa. A operação foi revertida. " + linkError.message }, 500)
    }

    return json({ ok: true, email, role, message: "Convite enviado e acesso vinculado à empresa." }, 201)
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado ao processar o convite."
    return json({ error: message }, 500)
  }
})
