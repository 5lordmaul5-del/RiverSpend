-- Allow the creator to read the company row during the two-step owner bootstrap.
-- Membership read remains limited to the authenticated user's own membership.
DROP POLICY IF EXISTS rivercloud_company_member_read ON public.rivercloud_companies;
CREATE POLICY rivercloud_company_member_read ON public.rivercloud_companies
  FOR SELECT TO authenticated
  USING (
    created_by = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.rivercloud_company_memberships m
      WHERE m.company_id = id
        AND m.user_id = (SELECT auth.uid())
        AND m.status = 'active'
    )
  );
