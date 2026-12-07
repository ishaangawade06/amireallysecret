CREATE TABLE public.profiles (id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, username text UNIQUE NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated; GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read profiles" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "own profile ins" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());
CREATE POLICY "own profile upd" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid());

CREATE TABLE public.friendships (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), requester uuid NOT NULL, addressee uuid NOT NULL, status text NOT NULL DEFAULT 'pending', created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(requester, addressee));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.friendships TO authenticated; GRANT ALL ON public.friendships TO service_role;
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
CREATE POLICY "see own" ON public.friendships FOR SELECT TO authenticated USING (auth.uid() IN (requester, addressee));
CREATE POLICY "send" ON public.friendships FOR INSERT TO authenticated WITH CHECK (requester = auth.uid() AND status = 'pending' AND addressee <> auth.uid());
CREATE POLICY "accept" ON public.friendships FOR UPDATE TO authenticated USING (addressee = auth.uid()) WITH CHECK (addressee = auth.uid());
CREATE POLICY "remove" ON public.friendships FOR DELETE TO authenticated USING (auth.uid() IN (requester, addressee));

CREATE OR REPLACE FUNCTION public.are_friends(a uuid, b uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM friendships WHERE status='accepted' AND ((requester=a AND addressee=b) OR (requester=b AND addressee=a)))
$$;
REVOKE EXECUTE ON FUNCTION public.are_friends(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.are_friends(uuid, uuid) TO authenticated;

CREATE TABLE public.locations (user_id uuid PRIMARY KEY, lat double precision NOT NULL, lng double precision NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.locations TO authenticated; GRANT ALL ON public.locations TO service_role;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "see self or friends" ON public.locations FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.are_friends(auth.uid(), user_id));
CREATE POLICY "write own ins" ON public.locations FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "write own upd" ON public.locations FOR UPDATE TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.vault_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL DEFAULT auth.uid(), name text NOT NULL, kind text NOT NULL, body text, file_path text, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vault_items TO authenticated; GRANT ALL ON public.vault_items TO service_role;
ALTER TABLE public.vault_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own vault" ON public.vault_items FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "vault files own" ON storage.objects FOR ALL TO authenticated USING (bucket_id='vault' AND (storage.foldername(name))[1] = auth.uid()::text) WITH CHECK (bucket_id='vault' AND (storage.foldername(name))[1] = auth.uid()::text);