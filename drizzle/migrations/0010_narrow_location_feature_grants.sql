REVOKE ALL ON public.sharing_settings,public.location_history,public.saved_places,public.safety_alerts FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.sharing_settings TO authenticated;
GRANT SELECT,DELETE ON public.location_history TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.saved_places TO authenticated;
GRANT SELECT,INSERT,DELETE ON public.safety_alerts TO authenticated;
GRANT ALL ON public.sharing_settings,public.location_history,public.saved_places,public.safety_alerts TO service_role;