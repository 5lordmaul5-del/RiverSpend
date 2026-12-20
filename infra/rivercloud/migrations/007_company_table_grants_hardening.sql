REVOKE ALL ON TABLE public.rivercloud_companies FROM anon;
REVOKE ALL ON TABLE public.rivercloud_company_memberships FROM anon;
GRANT SELECT, INSERT ON TABLE public.rivercloud_companies TO authenticated;
GRANT SELECT, INSERT ON TABLE public.rivercloud_company_memberships TO authenticated;
