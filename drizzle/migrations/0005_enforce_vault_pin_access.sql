CREATE OR REPLACE FUNCTION public.vault_request_authorized()
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE supplied text;
BEGIN
  supplied := (coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb)->>'x-vault-pin';
  IF auth.uid() IS NULL OR supplied IS NULL OR supplied !~ '^[0-9]{4,8}$' THEN RETURN false; END IF;
  RETURN public.check_vault_pin(supplied);
END;
$$;
REVOKE ALL ON FUNCTION public.vault_request_authorized() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vault_request_authorized() TO authenticated, service_role;
DROP POLICY "own vault" ON public.vault_items;
CREATE POLICY "PIN protected owner vault" ON public.vault_items FOR ALL TO authenticated
USING (user_id = (select auth.uid()) AND (select public.vault_request_authorized()))
WITH CHECK (user_id = (select auth.uid()) AND (select public.vault_request_authorized()));
DROP POLICY "vault files own" ON storage.objects;
CREATE POLICY "PIN protected vault files" ON storage.objects FOR ALL TO authenticated
USING (bucket_id = 'vault' AND (storage.foldername(name))[1] = (select auth.uid())::text AND (select public.vault_request_authorized()))
WITH CHECK (bucket_id = 'vault' AND (storage.foldername(name))[1] = (select auth.uid())::text AND (select public.vault_request_authorized()));