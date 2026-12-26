REVOKE ALL ON TABLE public.rivercloud_companies FROM anon, authenticated;
REVOKE ALL ON TABLE public.rivercloud_company_memberships FROM anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.rivercloud_companies TO authenticated;
GRANT SELECT, INSERT ON TABLE public.rivercloud_company_memberships TO authenticated;
