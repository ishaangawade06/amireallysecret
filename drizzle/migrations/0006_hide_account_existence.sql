CREATE OR REPLACE FUNCTION public.send_friend_request(_username text)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare t uuid;
begin
  if auth.uid() is null then return 'error'; end if;
  select id into t from profiles where username = lower(trim(_username));
  if t is null then return 'sent'; end if;
  if t = auth.uid() then return 'self'; end if;
  if exists (select 1 from friendships where (requester=auth.uid() and addressee=t) or (requester=t and addressee=auth.uid())) then return 'sent'; end if;
  insert into friendships(requester, addressee) values (auth.uid(), t);
  return 'sent';
end $function$;