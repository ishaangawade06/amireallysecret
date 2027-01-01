import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useCallback, useRef } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { useServerFn } from "@tanstack/react-start";
import { loginWithUsername } from "@/lib/login.functions";
import type * as LT from "leaflet";
import { createVaultClient } from "@/lib/vault-access";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "IamSecret" }, { name: "description", content: "Find your friends. Keep your secrets." }] }),
  component: App,
});

const inp = "w-full rounded-md border border-input bg-muted px-3 py-2 text-sm outline-hidden focus:border-primary";
const btn = "rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50";
const ghost = "rounded-md border border-border px-3 py-1.5 text-xs hover:border-primary";

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    return () => data.subscription.unsubscribe();
  }, []);
  if (!ready) return null;
  return session ? <Home uid={session.user.id} /> : <Auth />;
}

function Logo() {
  return <div className="text-xl font-bold tracking-tight">Iam<span className="text-primary">Secret</span><span className="mono text-primary">_</span></div>;
}

function Auth() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState(""); const [pw, setPw] = useState("");
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const userLogin = useServerFn(loginWithUsername);
  async function go(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg("");
    if (mode === "in" && !email.includes("@")) {
      const r = await userLogin({ data: { username: email, password: pw } }).catch(() => null);
      if (!r || !r.ok) { setBusy(false); return setMsg(r?.error ?? "Wrong username or password"); }
      await supabase.auth.setSession({ access_token: r.access_token, refresh_token: r.refresh_token });
      return setBusy(false);
    }
    const r = mode === "in"
      ? await supabase.auth.signInWithPassword({ email, password: pw })
      : await supabase.auth.signUp({ email, password: pw, options: { emailRedirectTo: window.location.origin } });
    setBusy(false);
    if (r.error) return setMsg(r.error.message);
    if (mode === "up" && !r.data.session) setMsg("Check your inbox to confirm your email.");
  }
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <form onSubmit={go} className="w-full max-w-sm space-y-4">
        <Logo />
        <p className="text-sm text-muted-foreground">Your people on a map. Your secrets in a box.</p>
        <button type="button" onClick={async () => { const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin }); if (r.error) setMsg(r.error.message); }} className="flex w-full items-center justify-center gap-2.5 rounded-md border border-[#8E918F] bg-[#131314] px-3 py-2 text-sm font-medium text-[#E3E3E3]"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.170 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.980-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>Continue with Google</button>
        <div className="mono text-center text-xs text-muted-foreground">or</div>
        <input className={inp} type={mode === "in" ? "text" : "email"} autoCapitalize="none" placeholder={mode === "in" ? "Email or username" : "Email"} value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className={inp} type="password" placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} required minLength={6} />
        <button className={btn + " w-full"} disabled={busy}>{mode === "in" ? "Sign in" : "Create account"}</button>
        {msg && <p className="text-sm text-primary">{msg}</p>}
        <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setMode(mode === "in" ? "up" : "in")}>
          {mode === "in" ? "New here? Create an account" : "Have an account? Sign in"}
        </button>
      </form>
    </div>
  );
}

function Home({ uid }: { uid: string }) {
  const [username, setUsername] = useState<string | null | undefined>(undefined);
  const [tab, setTab] = useState<"friends" | "vault">("friends");
  const [nonce, setNonce] = useState(0);
  const [spinning, setSpinning] = useState(false);
  function refresh() {
    setSpinning(true);
    setNonce((n) => n + 1);
    setTimeout(() => setSpinning(false), 700);
  }
  useEffect(() => {
    supabase.from("profiles").select("username").eq("id", uid).maybeSingle().then(({ data }) => setUsername(data?.username ?? null));
  }, [uid]);
  if (username === undefined) return null;
  if (username === null) return <PickName uid={uid} onDone={setUsername} />;
  return (
    <div className="mx-auto max-w-md px-4 py-6">
      <header className="mb-6 flex items-center justify-between">
        <Logo />
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="mono">@{username}</span>
          <button
            type="button"
            className="rounded-md border border-border p-1.5 hover:border-primary"
            onClick={refresh}
            aria-label="Refresh"
            title="Refresh"
          >
            <svg
              aria-hidden="true"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={spinning ? "animate-spin" : ""}
            >
              <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
              <path d="M21 3v5h-5" />
            </svg>
          </button>
          <SetPassword />
          <InstallButton />
          <button className={ghost} onClick={() => supabase.auth.signOut()}>Sign out</button>
        </div>
      </header>
      <nav className="mb-6 flex gap-1 border-b border-border">
        {(["friends", "vault"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={"px-4 py-2 text-sm capitalize -mb-px border-b-2 " + (tab === t ? "border-primary text-foreground" : "border-transparent text-muted-foreground")}>
            {t === "friends" ? "Friends" : "My vault"}
          </button>
        ))}
      </nav>
      {tab === "friends" ? <Friends key={nonce} uid={uid} /> : <PinGate key={nonce} uid={uid} />}
    </div>
  );
}

function PickName({ uid, onDone }: { uid: string; onDone: (n: string) => void }) {
  const [n, setN] = useState(""); const [err, setErr] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const name = n.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(name)) return setErr("3–20 letters, numbers or _");
    const { error } = await supabase.from("profiles").insert({ id: uid, username: name });
    if (error) return setErr(error.code === "23505" ? "That name is taken" : error.message);
    onDone(name);
  }
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <form onSubmit={save} className="w-full max-w-sm space-y-4">
        <Logo />
        <p className="text-sm text-muted-foreground">Pick a username. Friends find you by it.</p>
        <input className={inp + " mono"} placeholder="username" value={n} onChange={(e) => setN(e.target.value)} />
        <button className={btn + " w-full"}>Continue</button>
        {err && <p className="text-sm text-destructive">{err}</p>}
      </form>
    </div>
  );
}

type Fr = { id: string; requester: string; addressee: string; status: string };
type Loc = { user_id: string; lat: number; lng: number; accuracy: number | null; updated_at: string };

function ago(t: string) {
  const s = Math.round((Date.now() - new Date(t).getTime()) / 1000);
  if (s < 60) return "just now"; if (s < 3600) return Math.floor(s / 60) + " min ago";
  if (s < 86400) return Math.floor(s / 3600) + " h ago"; return Math.floor(s / 86400) + " d ago";
}

function Friends({ uid }: { uid: string }) {
  const [rows, setRows] = useState<Fr[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [locs, setLocs] = useState<Record<string, Loc>>({});
  const [q, setQ] = useState(""); const [msg, setMsg] = useState("");
  const [sharing, setSharing] = useState<string>("");
  const [open, setOpen] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null); const [draft, setDraft] = useState("");
  const [showAll, setShowAll] = useState(true);

  const load = useCallback(async () => {
    const { data } = await supabase.from("friendships").select("*");
    const fr = (data ?? []) as Fr[]; setRows(fr);
    const ids = [...new Set(fr.flatMap((r) => [r.requester, r.addressee]))];
    if (ids.length) {
      const { data: p } = await supabase.from("profiles").select("id,username").in("id", ids);
      setNames(Object.fromEntries((p ?? []).map((x) => [x.id, x.username])));
    }
    const { data: n } = await supabase.from("friend_notes").select("friend_id,note");
    setNotes(Object.fromEntries((n ?? []).map((x) => [x.friend_id, x.note])));
    const { data: l } = await supabase.from("locations").select("*");
    setLocs(Object.fromEntries(((l ?? []) as Loc[]).map((x) => [x.user_id, x])));
  }, []);

  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);

  useEffect(() => {
    const cap = (window as any).Capacitor;
    if (cap?.isNativePlatform?.()) {
      // Android app: keeps tracking with the screen off or the app closed.
      // The native bridge on a remote URL has no registerPlugin; it lives in @capacitor/core's JS.
      let wid: string | undefined; let BG: any; let gone = false;
      import("@capacitor/core").then(({ registerPlugin }) => { if (gone) return; BG = registerPlugin("BackgroundGeolocation");
      BG.addWatcher({ backgroundMessage: "Sharing your location with friends", backgroundTitle: "IamSecret", requestPermissions: true, stale: false, distanceFilter: 0 },
        async (p: any, err: any) => {
          if (err) { setSharing(err.code === "NOT_AUTHORIZED" ? "Allow location \"All the time\" in phone settings" : "Location error"); if (err.code === "NOT_AUTHORIZED") BG.openSettings(); return; }
          setSharing(`Sharing live, even in background · ±${Math.round(p.accuracy)} m`);
          await supabase.from("locations").upsert({ user_id: uid, lat: p.latitude, lng: p.longitude, accuracy: Math.round(p.accuracy), updated_at: new Date().toISOString() });
        }).then((id: string) => { if (gone) BG.removeWatcher({ id }); else wid = id; });
      }).catch(() => setSharing("Location error"));
      return () => { gone = true; if (wid) BG.removeWatcher({ id: wid }); };
    }
    if (!("geolocation" in navigator)) { setSharing("Location not supported on this device"); return; }
    const id = navigator.geolocation.watchPosition(
      async (p) => {
        setSharing(`Sharing your live location · accurate to ±${Math.round(p.coords.accuracy)} m`);
        await supabase.from("locations").upsert({ user_id: uid, lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy), updated_at: new Date().toISOString() });
      },
      () => setSharing("Location is off — allow it in your browser so friends can see you"),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [uid]);

  async function add(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    const { data: r } = await supabase.rpc("send_friend_request", { _username: q });
    setMsg(({ sent: "If that username exists, a request was sent", self: "That's you" } as Record<string, string>)[r as string] ?? "Something went wrong"); setQ(""); load();
  }
  const accept = async (id: string) => { await supabase.from("friendships").update({ status: "accepted" }).eq("id", id); load(); };
  const remove = async (id: string) => { await supabase.from("friendships").delete().eq("id", id); load(); };

  async function saveNote(f: string) {
    const v = draft.trim().slice(0, 60);
    if (v) await supabase.from("friend_notes").upsert({ owner: uid, friend_id: f, note: v, updated_at: new Date().toISOString() });
    else await supabase.from("friend_notes").delete().eq("friend_id", f);
    setEditing(null); load();
  }
  const other = (r: Fr) => (r.requester === uid ? r.addressee : r.requester);
  const friends = rows.filter((r) => r.status === "accepted");
  const incoming = rows.filter((r) => r.status === "pending" && r.addressee === uid);
  const outgoing = rows.filter((r) => r.status === "pending" && r.requester === uid);

  return (
    <div className="space-y-6">
      <p className="mono flex items-center gap-2 text-xs text-muted-foreground"><span className="h-2 w-2 rounded-full bg-primary animate-pulse" />{sharing || "Getting your location…"}</p>
      <form onSubmit={add} className="flex gap-2">
        <input className={inp + " mono"} placeholder="Add friend by username" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className={btn}>Add</button>
      </form>
      {msg && <p className="text-sm text-primary">{msg}</p>}

      {incoming.length > 0 && (
        <section><h3 className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">Requests</h3>
          {incoming.map((r) => (
            <div key={r.id} className="mb-2 flex items-center justify-between rounded-md bg-card px-4 py-3">
              <span className="mono">@{names[r.requester]}</span>
              <div className="flex gap-2"><button className={ghost} onClick={() => accept(r.id)}>Accept</button><button className={ghost} onClick={() => remove(r.id)}>Decline</button></div>
            </div>))}
        </section>)}

      {friends.some((r) => locs[other(r)]) && (
        <section>
          <div className="mb-2 flex items-center justify-between"><h3 className="text-xs uppercase tracking-widest text-muted-foreground">Everyone on the map</h3>
            <button className={ghost} onClick={() => setShowAll(!showAll)}>{showAll ? "Hide map" : "Show map"}</button></div>
          {showAll && <AllMap pins={friends.flatMap((r) => { const f = other(r); const l = locs[f]; return l ? [{ id: f, lat: l.lat, lng: l.lng, acc: l.accuracy, label: notes[f] ? `${notes[f]} (@${names[f] ?? ""})` : "@" + (names[f] ?? ""), seen: ago(l.updated_at) }] : []; })} me={locs[uid]} />}
        </section>)}

      <section><h3 className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">Friends</h3>
        {friends.length === 0 && <p className="text-sm text-muted-foreground">No friends yet. Add someone above.</p>}
        {friends.map((r) => { const f = other(r); const l = locs[f]; return (
          <div key={r.id} className="mb-2 rounded-md bg-card">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 py-3">
              <div className="min-w-0">
                {notes[f] && <div className="truncate font-semibold">{notes[f]}</div>}
                <div className={"mono truncate " + (notes[f] ? "text-xs text-muted-foreground" : "")}>@{names[f]}</div>
                <div className="text-xs text-muted-foreground">{l ? `Seen ${ago(l.updated_at)}${l.accuracy ? ` · ±${Math.round(l.accuracy)} m` : ""}` : "Hasn't shared location yet"}</div></div>
              <div className="flex gap-2">{l && <button className={ghost} onClick={() => setOpen(open === f ? null : f)}>{open === f ? "Hide" : "Map"}</button>}
                <button className={ghost} onClick={() => { setEditing(f); setDraft(notes[f] ?? ""); }}>Note</button>
                <button className={ghost} onClick={() => remove(r.id)}>Remove</button></div>
            </div>
            {editing === f && (
              <form className="flex gap-2 px-4 pb-3" onSubmit={(e) => { e.preventDefault(); saveNote(f); }}>
                <input autoFocus className={inp} maxLength={60} placeholder="Who is this? e.g. Aryan (only you see this)" value={draft} onChange={(e) => setDraft(e.target.value)} />
                <button className={btn}>Save</button>
              </form>)}
            {open === f && l && (
              <div className="px-4 pb-4">
                <iframe title="map" className="h-72 w-full rounded-md border border-border" src={`https://www.openstreetmap.org/export/embed.html?bbox=${l.lng - 0.005},${l.lat - 0.003},${l.lng + 0.005},${l.lat + 0.003}&layer=mapnik&marker=${l.lat},${l.lng}`} />
                <a className="mono mt-2 inline-block text-xs text-primary" href={`https://www.google.com/maps?q=${l.lat},${l.lng}`} target="_blank" rel="noreferrer">{l.lat.toFixed(5)}, {l.lng.toFixed(5)} ↗</a>
              </div>)}
          </div>); })}
      </section>
      {outgoing.length > 0 && <p className="text-xs text-muted-foreground">Waiting for {outgoing.length} friend {outgoing.length === 1 ? "request" : "requests"} to be accepted.</p>}
    </div>
  );
}

type Pin = { id: string; lat: number; lng: number; acc: number | null; label: string; seen: string };
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function AllMap({ pins, me }: { pins: Pin[]; me: Loc | undefined }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LT.Map | null>(null);
  const layer = useRef<LT.LayerGroup | null>(null);
  const L = useRef<typeof LT | null>(null);
  const fitted = useRef(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let dead = false;
    (async () => {
      const mod = await import("leaflet"); await import("leaflet/dist/leaflet.css");
      if (dead || !el.current) return;
      L.current = mod;
      map.current = mod.map(el.current, { zoomSnap: 0.25, wheelPxPerZoomLevel: 120 }).setView([20, 0], 2);
      mod.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map.current);
      layer.current = mod.layerGroup().addTo(map.current);
      setReady(true);
    })();
    return () => { dead = true; map.current?.remove(); map.current = null; };
  }, []);
  useEffect(() => {
    const Lm = L.current, m = map.current, g = layer.current;
    if (!ready || !Lm || !m || !g) return;
    g.clearLayers();
    const pts: [number, number][] = [];
    for (const p of pins) {
      if (p.acc) Lm.circle([p.lat, p.lng], { radius: p.acc, color: "#c6f432", weight: 1, fillOpacity: 0.1 }).addTo(g);
      Lm.circleMarker([p.lat, p.lng], { radius: 8, color: "#0a0a0a", weight: 2, fillColor: "#c6f432", fillOpacity: 1 })
        .bindTooltip(esc(p.label), { permanent: true, direction: "top", offset: [0, -8] })
        .bindPopup(`<b>${esc(p.label)}</b><br>Seen ${p.seen}<br><a href="https://www.google.com/maps?q=${p.lat},${p.lng}" target="_blank" rel="noreferrer">Open in Google Maps</a>`).addTo(g);
      pts.push([p.lat, p.lng]);
    }
    if (me) { Lm.circleMarker([me.lat, me.lng], { radius: 7, color: "#fff", weight: 2, fillColor: "#3b82f6", fillOpacity: 1 }).bindTooltip("You").addTo(g); pts.push([me.lat, me.lng]); }
    if (!fitted.current && pts.length) { fitted.current = true; m.fitBounds(pts, { padding: [40, 40], maxZoom: 17 }); }
  }, [pins, me, ready]);
  return <div ref={el} className="h-96 w-full overflow-hidden rounded-md border border-border" />;
}

function SetPassword() {
  return <button className={ghost} onClick={async () => {
    const pw = prompt("Set a password so you can also sign in with your username + password (min 6 characters):");
    if (!pw) return; if (pw.length < 6) return alert("At least 6 characters");
    const { error } = await supabase.auth.updateUser({ password: pw });
    alert(error ? error.message : "Password set. You can now sign in with your username and this password.");
  }}>Password</button>;
}

type Item = { id: string; name: string; kind: string; body: string | null; file_path: string | null; created_at: string };

function Vault({ uid, client }: { uid: string; client: ReturnType<typeof createVaultClient> }) {
  const [items, setItems] = useState<Item[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [name, setName] = useState(""); const [body, setBody] = useState("");
  const [file, setFile] = useState<File | null>(null); const [busy, setBusy] = useState(false);
  const [view, setView] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await client.from("vault_items").select("*").order("created_at", { ascending: false });
    if (error) { setError("Couldn't open your vault. Close it and unlock again."); return; }
    const list = (data ?? []) as Item[]; setItems(list);
    setError("");
  }, [client]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    let closed = false;
    let objectUrl: string | null = null;
    const path = items.find((i) => i.id === view)?.file_path;
    setUrls({});
    if (path) {
      client.storage.from("vault").download(path).then(({ data, error }) => {
        if (closed) return;
        if (error || !data) { setError("Couldn't open this file. Close the vault and unlock again."); return; }
        objectUrl = URL.createObjectURL(data);
        setUrls({ [path]: objectUrl });
      });
    }
    return () => { closed = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [view, items, client]);

  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!name.trim() || (!body.trim() && !file)) return;
    setBusy(true);
    let file_path: string | null = null; let kind = "text";
    if (file) {
      kind = file.type.startsWith("video") ? "video" : file.type.startsWith("image") ? "photo" : "file";
      file_path = `${uid}/${crypto.randomUUID()}-${file.name}`;
      const { error } = await client.storage.from("vault").upload(file_path, file);
      if (error) { setBusy(false); return alert(error.message); }
    }
    const { error } = await client.from("vault_items").insert({ name: name.trim(), kind, body: body.trim() || null, file_path });
    if (error) { setBusy(false); setError("Couldn't save your item. Close the vault and unlock again."); return; }
    setName(""); setBody(""); setFile(null); setBusy(false);
    (document.getElementById("vf") as HTMLInputElement).value = ""; load();
  }
  async function del(i: Item) {
    if (!confirm(`Delete "${i.name}" forever?`)) return;
    if (i.file_path) {
      const { error } = await client.storage.from("vault").remove([i.file_path]);
      if (error) { setError("Couldn't delete this file."); return; }
    }
    const { error } = await client.from("vault_items").delete().eq("id", i.id);
    if (error) { setError("Couldn't delete this item."); return; }
    setView(null); load();
  }

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <form onSubmit={save} className="space-y-3 rounded-md border border-dashed border-border p-4">
        <input className={inp} placeholder="Name it" value={name} onChange={(e) => setName(e.target.value)} />
        <textarea className={inp + " min-h-24"} placeholder="Write anything… only you can see this" value={body} onChange={(e) => setBody(e.target.value)} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <input id="vf" type="file" accept="image/*,video/*" className="text-xs text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-foreground" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <button className={btn} disabled={busy}>{busy ? "Locking…" : "Lock it away"}</button>
        </div>
      </form>
      {items.length === 0 && <p className="text-sm text-muted-foreground">Your vault is empty.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((i) => (
          <div key={i.id} className="rounded-md bg-card p-4">
            <div className="mb-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
              <button className="min-w-0 truncate text-left font-semibold" onClick={() => setView(view === i.id ? null : i.id)}>{i.name}</button>
              <span className="mono text-[10px] uppercase text-primary">{i.kind}</span>
            </div>
            {view === i.id ? (
              <div className="space-y-2">
                {i.file_path && urls[i.file_path] && (i.kind === "video"
                  ? <video src={urls[i.file_path]} controls className="w-full rounded" />
                  : <img src={urls[i.file_path]} alt={i.name} className="w-full rounded" />)}
                {i.body && <p className="whitespace-pre-wrap text-sm">{i.body}</p>}
                <button className={ghost} onClick={() => del(i)}>Delete</button>
              </div>
            ) : <button className="mono text-xs text-muted-foreground" onClick={() => setView(i.id)}>•••••• tap to reveal</button>}
          </div>))}
      </div>
    </div>
  );
}

// Set to the GitHub release link once the repo is connected, e.g. https://github.com/<you>/<repo>/releases/latest/download/IamSecret.apk
const APK_URL = "https://github.com/ishaangawade06/amireallysecret/releases/download/latest/IamSecret.apk";

function InstallButton() {
  const [evt, setEvt] = useState<any>(null);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
    const h = (e: Event) => { e.preventDefault(); setEvt(e); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);
  if (installed || (typeof window !== "undefined" && (window as any).Capacitor?.isNativePlatform?.())) return null;
  return <button className={ghost} onClick={async () => {
    if (/android/i.test(navigator.userAgent) && APK_URL) { window.location.href = APK_URL; return; }
    if (evt) { evt.prompt(); await evt.userChoice; setEvt(null); return; }
    alert(/iphone|ipad/i.test(navigator.userAgent)
      ? "On iPhone/iPad: tap the Share button in Safari, then \"Add to Home Screen\"."
      : "On Android: open this site in Chrome, tap ⋮ menu → \"Install app\". It installs like a normal app.");
  }}>Get app</button>;
}

function PinGate({ uid }: { uid: string }) {
  const [has, setHas] = useState<boolean | null>(null);
  const [client, setClient] = useState<ReturnType<typeof createVaultClient> | null>(null);
  const [pin, setPin] = useState(""); const [pin2, setPin2] = useState("");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { supabase.rpc("has_vault_pin").then(({ data }) => setHas(!!data)); }, []);
  if (client) return <Vault uid={uid} client={client} />;
  if (has === null) return null;
  async function go(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    if (!/^[0-9]{4,8}$/.test(pin)) return setErr("PIN must be 4–8 digits");
    setBusy(true);
    if (!has) {
      if (pin !== pin2) { setBusy(false); return setErr("PINs don't match"); }
      const { data } = await supabase.rpc("set_vault_pin", { _pin: pin });
      setBusy(false); if (!data) return setErr("Couldn't save PIN"); setClient(createVaultClient(pin)); setPin(""); setPin2("");
    } else {
      const { data } = await supabase.rpc("check_vault_pin", { _pin: pin });
      setBusy(false); if (!data) { setPin(""); return setErr("Wrong PIN"); } setClient(createVaultClient(pin)); setPin("");
    }
  }
  return (
    <form onSubmit={go} className="mx-auto max-w-xs space-y-3 py-10 text-center">
      <p className="text-sm text-muted-foreground">{has ? "Enter your vault PIN" : "Create a vault PIN (4–8 digits). You'll need it every time you open the vault."}</p>
      <input aria-label="Vault PIN" className={inp + " mono text-center tracking-[0.5em]"} type="password" inputMode="numeric" autoFocus maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
      {!has && <input aria-label="Confirm PIN" placeholder="Confirm PIN" className={inp + " mono text-center tracking-[0.5em]"} type="password" inputMode="numeric" maxLength={8} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ""))} />}
      <button className={btn + " w-full"} disabled={busy}>{has ? "Unlock" : "Set PIN"}</button>
      {err && <p className="text-sm text-destructive">{err}</p>}
    </form>
  );
}
