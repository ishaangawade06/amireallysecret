import { readFileSync } from "node:fs";
import { beforeAll, afterAll, describe, expect, it } from "vitest";

// Opt-in live checks with two disposable test-user sessions. Never use real accounts.
const paths = [process.env["FRIEND_TEST_SESSION_A"], process.env["FRIEND_TEST_SESSION_B"]];
describe.skipIf(!paths.every(Boolean))("Friendship access integration", () => {
  let users: { id: string; token: string; username: string }[] = [];
  let base = "";
  let key = "";
  let friendshipId: string | undefined;
  async function request(index: number, path: string, method = "GET", body?: unknown) {
    const user = users[index]!;
    return fetch(`${base}/rest/v1/${path}`, {
      method,
      headers: { apikey: key, Authorization: `Bearer ${user.token}`, "Content-Type": "application/json", Prefer: "return=representation" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }
  async function visible(index: number, target: string) {
    const response = await request(index, `profiles?id=eq.${target}&select=id`);
    expect(response.status).toBe(200);
    return (await response.json() as unknown[]).length;
  }
  beforeAll(async () => {
    const env = readFileSync(".env", "utf8");
    const value = (name: string) => env.match(new RegExp(`^${name}=["']?([^"'\\r\\n]+)`, "m"))?.[1] ?? "";
    base = process.env["VITE_SUPABASE_URL"] ?? value("VITE_SUPABASE_URL");
    key = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? value("VITE_SUPABASE_PUBLISHABLE_KEY");
    users = paths.map((path) => {
      const saved = JSON.parse(readFileSync(path!, "utf8")) as { session: { user: { id: string }; access_token: string } };
      return { id: saved.session.user.id, token: saved.session.access_token, username: `test_${saved.session.user.id.slice(0, 8)}` };
    });
    for (const [index, user] of users.entries()) {
      const response = await request(index, "profiles", "POST", { id: user.id, username: user.username });
      expect(response.status).toBe(201);
    }
  });
  afterAll(async () => {
    if (friendshipId) expect((await request(0, `friendships?id=eq.${friendshipId}`, "DELETE")).status).toBe(200);
    // Test auth users and their profiles are removed by the test-session service.
  });
  it("hides recipients until acceptance, preserves incoming sender identity, and revokes access on demotion/removal", async () => {
    const a = users[0]!, b = users[1]!;
    expect(await visible(0, a.id)).toBe(1);
    expect(await visible(0, b.id)).toBe(0);
    const sent = await request(0, "rpc/send_friend_request", "POST", { _username: b.username });
    expect(sent.status).toBe(200);
    expect(await sent.json()).toBe("sent");
    const listed = await request(0, `friendships?requester=eq.${a.id}&addressee=eq.${b.id}&select=id`);
    const rows = await listed.json() as { id: string }[];
    expect(rows.length).toBe(1);
    friendshipId = rows[0]!.id;
    expect(await visible(0, b.id)).toBe(0);
    expect(await visible(1, a.id)).toBe(1);
    expect((await request(1, `friendships?id=eq.${friendshipId}`, "PATCH", { status: "accepted" })).status).toBe(200);
    expect(await visible(0, b.id)).toBe(1);
    expect(await visible(1, a.id)).toBe(1);
    expect((await request(1, `friendships?id=eq.${friendshipId}`, "PATCH", { status: "pending" })).status).toBe(200);
    expect(await visible(0, b.id)).toBe(0);
    expect((await request(1, `friendships?id=eq.${friendshipId}`, "DELETE")).status).toBe(200);
    friendshipId = undefined;
    expect(await visible(0, b.id)).toBe(0);
    expect(await visible(1, a.id)).toBe(0);
  });
  it("denies arbitrary direct inserts and creates no row for an unknown username", async () => {
    const a = users[0]!;
    const invalid = await request(0, "friendships", "POST", { requester: a.id, addressee: "00000000-0000-4000-8000-000000000001", status: "pending" });
    expect(invalid.status).toBe(403);
    const unknown = await request(0, "rpc/send_friend_request", "POST", { _username: `absent_${a.id}` });
    expect(unknown.status).toBe(200);
    expect(await unknown.json()).toBe("sent");
    const rows = await request(0, `friendships?requester=eq.${a.id}&select=id`);
    expect(rows.status).toBe(200);
    expect(await rows.json()).toEqual([]);
  });
});