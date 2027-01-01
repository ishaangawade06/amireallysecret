ALTER POLICY "read own or connected" ON public.profiles USING (
 id = auth.uid() OR EXISTS (
 SELECT 1 FROM public.friendships f WHERE
 (f.status = 'accepted' AND ((f.requester = auth.uid() AND f.addressee = profiles.id) OR (f.addressee = auth.uid() AND f.requester = profiles.id)))
 OR (f.status = 'pending' AND f.addressee = auth.uid() AND f.requester = profiles.id)
 )
);
REVOKE INSERT ON public.friendships FROM authenticated, anon;
DROP POLICY "send" ON public.friendships;
