import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";

// Each open gets a separate, memory-only client. Never attach the PIN globally.
export function createVaultClient(pin: string) {
  if (!/^[0-9]{4,8}$/.test(pin)) throw new Error("Invalid vault PIN");
  return createClient<Database>(
    import.meta.env["VITE_SUPABASE_URL"],
    import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"],
    {
      global: { headers: { "x-vault-pin": pin } },
      accessToken: async () => {
        const { data } = await supabase.auth.getSession();
        return data.session?.access_token ?? null;
      },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    },
  );
}