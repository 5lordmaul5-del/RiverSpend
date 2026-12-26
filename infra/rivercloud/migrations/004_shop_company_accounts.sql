-- RiverCloud company accounts shared with RiverSpendShop.
-- Existing personal accounts and listings remain valid: products.company_id is nullable.
BEGIN;

CREATE TABLE IF NOT EXISTS public.rivercloud_companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$'),
  display_name text NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 2 AND 120),
  legal_name text NOT NULL CHECK (char_length(trim(legal_name)) BETWEEN 2 AND 180),
  company_type text NOT NULL DEFAULT 'company'
    CHECK (company_type IN ('company', 'sole_proprietor', 'individual_business', 'nonprofit', 'other')),
  country_code char(2) NOT NULL DEFAULT 'IT',
  vat_number text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'suspended', 'rejected')),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rivercloud_company_memberships (
  company_id uuid NOT NULL REFERENCES public.rivercloud_companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'admin', 'catalog_manager', 'orders_manager', 'finance', 'viewer')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, user_id)
);

CREATE INDEX IF NOT EXISTS rivercloud_company_memberships_user_idx
  ON public.rivercloud_company_memberships(user_id, company_id);

ALTER TABLE public.rivercloud_companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rivercloud_company_memberships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rivercloud_company_member_read ON public.rivercloud_companies;
CREATE POLICY rivercloud_company_member_read ON public.rivercloud_companies
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.rivercloud_company_memberships m
    WHERE m.company_id = id AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
  ));

DROP POLICY IF EXISTS rivercloud_company_self_register ON public.rivercloud_companies;
CREATE POLICY rivercloud_company_self_register ON public.rivercloud_companies
  FOR INSERT TO authenticated
  WITH CHECK (created_by = (SELECT auth.uid()));

DROP POLICY IF EXISTS rivercloud_company_membership_read_self ON public.rivercloud_company_memberships;
CREATE POLICY rivercloud_company_membership_read_self ON public.rivercloud_company_memberships
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS rivercloud_company_first_owner ON public.rivercloud_company_memberships;
CREATE POLICY rivercloud_company_first_owner ON public.rivercloud_company_memberships
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND role = 'owner'
    AND status = 'active'
    AND EXISTS (
      SELECT 1 FROM public.rivercloud_companies c
      WHERE c.id = company_id AND c.created_by = (SELECT auth.uid())
    )
  );

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS company_id uuid
  REFERENCES public.rivercloud_companies(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS products_company_created_idx
  ON public.products(company_id, created_at DESC)
  WHERE company_id IS NOT NULL;

-- Keep existing private seller behavior, while allowing only active company
-- members with catalog rights to create/update company-owned listings.
DROP POLICY IF EXISTS products_authenticated_insert ON public.products;
CREATE POLICY products_authenticated_insert ON public.products
  FOR INSERT TO authenticated
  WITH CHECK (
    seller_id = (SELECT auth.uid())
    AND (
      company_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.rivercloud_company_memberships m
        JOIN public.rivercloud_companies c ON c.id = m.company_id
        WHERE m.company_id = company_id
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
        SELECT 1 FROM public.rivercloud_company_memberships m
        JOIN public.rivercloud_companies c ON c.id = m.company_id
        WHERE m.company_id = company_id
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
        SELECT 1 FROM public.rivercloud_company_memberships m
        JOIN public.rivercloud_companies c ON c.id = m.company_id
        WHERE m.company_id = company_id
          AND m.user_id = (SELECT auth.uid())
          AND m.status = 'active'
          AND c.status = 'active'
          AND m.role IN ('owner', 'admin', 'catalog_manager')
      )
    )
  );

COMMIT;
