import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Sign in with username + password without ever revealing the account's email to the browser.
export const loginWithUsername = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,20}$/), password: z.string().min(6).max(200) }).parse(d))
  .handler(async ({ data }) => {
    const fail = { ok: false as const, error: "Wrong username or password" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: p } = await supabaseAdmin.from("profiles").select("id").eq("username", data.username).maybeSingle();
    if (!p) return fail;
    const { data: u } = await supabaseAdmin.auth.admin.getUserById(p.id);
    const email = u.user?.email;
    if (!email) return fail;
    const { createClient } = await import("@supabase/supabase-js");
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    const c = createClient(process.env["SUPABASE_URL"]!, key, {
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => { const h = new Headers(init?.headers); if (h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization"); h.set("apikey", key); return fetch(input, { ...init, headers: h }); } },
    });
    const { data: s, error } = await c.auth.signInWithPassword({ email, password: data.password });
    if (error || !s.session) return fail;
    return { ok: true as const, access_token: s.session.access_token, refresh_token: s.session.refresh_token };
  });
