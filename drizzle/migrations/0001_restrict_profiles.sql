DROP POLICY "read profiles" ON public.profiles;
CREATE POLICY "read own or connected" ON public.profiles FOR SELECT TO authenticated USING (
  id = auth.uid() OR EXISTS (SELECT 1 FROM public.friendships f WHERE (f.requester = auth.uid() AND f.addressee = profiles.id) OR (f.addressee = auth.uid() AND f.requester = profiles.id))
);
CREATE OR REPLACE FUNCTION public.find_user_id(_username text) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM profiles WHERE username = lower(trim(_username)) AND auth.uid() IS NOT NULL
$$;
REVOKE EXECUTE ON FUNCTION public.find_user_id(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.find_user_id(text) TO authenticated;