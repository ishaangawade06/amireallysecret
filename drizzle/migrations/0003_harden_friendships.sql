CREATE OR REPLACE FUNCTION public.lock_friendship_people() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
begin
  if new.requester <> old.requester or new.addressee <> old.addressee then raise exception 'cannot change friendship members'; end if;
  return new;
end $$;
CREATE TRIGGER lock_friendship_people BEFORE UPDATE ON public.friendships FOR EACH ROW EXECUTE FUNCTION public.lock_friendship_people();
CREATE OR REPLACE FUNCTION public.are_friends(a uuid, b uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IN (a, b) AND EXISTS (SELECT 1 FROM friendships WHERE status='accepted' AND ((requester=a AND addressee=b) OR (requester=b AND addressee=a)))
$$;
CREATE FUNCTION public.send_friend_request(_username text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare t uuid;
begin
  if auth.uid() is null then return 'error'; end if;
  select id into t from profiles where username = lower(trim(_username));
  if t is null then return 'not_found'; end if;
  if t = auth.uid() then return 'self'; end if;
  if exists (select 1 from friendships where (requester=auth.uid() and addressee=t) or (requester=t and addressee=auth.uid())) then return 'exists'; end if;
  insert into friendships(requester, addressee) values (auth.uid(), t);
  return 'sent';
end $$;
REVOKE EXECUTE ON FUNCTION public.send_friend_request(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.send_friend_request(text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.find_user_id(text) FROM public, anon, authenticated;
COMMENT ON FUNCTION public.find_user_id(text) IS 'DEPRECATED: replaced by send_friend_request';