-- Correctly correlate product company ownership to the outer products row.
BEGIN;

DROP POLICY IF EXISTS products_authenticated_insert ON public.products;
CREATE POLICY products_authenticated_insert ON public.products
  FOR INSERT TO authenticated
  WITH CHECK (
    seller_id = (SELECT auth.uid())
    AND (
      company_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.rivercloud_company_memberships m
        JOIN public.rivercloud_companies c ON c.id = m.company_id
        WHERE m.company_id = products.company_id
          AND m.user_id = (SELECT auth.uid())
          AND m.status = 'active'
          AND c.status = 'active'
          AND m.role IN ('owner', 'admin', 'catalog_manager')
      )
    )
  );

DROP POLICY IF EXISTS products_owner_update ON public.products;
CREATE POLICY products_owner_update ON public.products
  FOR UPDATE TO authenticated
  USING (
    seller_id = (SELECT auth.uid())
    AND (
      company_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.rivercloud_company_memberships m
        JOIN public.rivercloud_companies c ON c.id = m.company_id
        WHERE m.company_id = products.company_id
          AND m.user_id = (SELECT auth.uid())
          AND m.status = 'active'
          AND c.status = 'active'
          AND m.role IN ('owner', 'admin', 'catalog_manager')
      )
    )
  )
  WITH CHECK (
    seller_id = (SELECT auth.uid())
    AND (
      company_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.rivercloud_company_memberships m
        JOIN public.rivercloud_companies c ON c.id = m.company_id
        WHERE m.company_id = products.company_id
          AND m.user_id = (SELECT auth.uid())
          AND m.status = 'active'
          AND c.status = 'active'
          AND m.role IN ('owner', 'admin', 'catalog_manager')
      )
    )
  );

COMMIT;
