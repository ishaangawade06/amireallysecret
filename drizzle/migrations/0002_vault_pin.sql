CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE TABLE public.vault_pins (user_id uuid PRIMARY KEY, pin_hash text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.vault_pins TO service_role;
ALTER TABLE public.vault_pins ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.has_vault_pin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ select exists(select 1 from public.vault_pins where user_id = auth.uid()) $$;
CREATE FUNCTION public.set_vault_pin(_pin text, _old text DEFAULT NULL) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
declare h text;
begin
  if auth.uid() is null or _pin !~ '^[0-9]{4,8}$' then return false; end if;
  select pin_hash into h from public.vault_pins where user_id = auth.uid();
  if h is not null and (_old is null or crypt(_old, h) <> h) then return false; end if;
  insert into public.vault_pins(user_id, pin_hash) values (auth.uid(), crypt(_pin, gen_salt('bf')))
  on conflict (user_id) do update set pin_hash = excluded.pin_hash, updated_at = now();
  return true;
end $$;
CREATE FUNCTION public.check_vault_pin(_pin text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, extensions AS $$
  select coalesce((select crypt(_pin, pin_hash) = pin_hash from public.vault_pins where user_id = auth.uid()), false) $$;
REVOKE EXECUTE ON FUNCTION public.has_vault_pin(), public.set_vault_pin(text,text), public.check_vault_pin(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_vault_pin(), public.set_vault_pin(text,text), public.check_vault_pin(text) TO authenticated;