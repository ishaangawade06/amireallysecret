import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ createClient: vi.fn(), getSession: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.createClient }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: mocks.getSession } } }));
import { createVaultClient } from "@/lib/vault-access";

describe("Vault PIN request isolation", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends the PIN only through a separate non-persistent client", () => {
    createVaultClient("123456");
    expect(mocks.createClient).toHaveBeenCalledWith(expect.anything(), expect.anything(), expect.objectContaining({
      global: { headers: { "x-vault-pin": "123456" } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    }));
  });

  it("rejects missing or malformed PINs before creating a client", () => {
    for (const pin of ["", "123", "abcd", "123456789"]) expect(() => createVaultClient(pin)).toThrow();
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("uses the current signed-in session rather than persisting a second session", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: { access_token: "test-session" } } });
    createVaultClient("1234");
    const options = mocks.createClient.mock.calls[0]?.[2] as { accessToken: () => Promise<string | null> };
    expect(await options.accessToken()).toBe("test-session");
    mocks.getSession.mockResolvedValue({ data: { session: null } });
    expect(await options.accessToken()).toBeNull();
  });
});