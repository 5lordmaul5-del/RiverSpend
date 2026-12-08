# Local migration replay retry

This commit intentionally retriggers the disposable RiverDev local Supabase workflow after adding the Shop core foundation migration `20261010140000_rs_shop_core_foundation.sql`. The previous run checked out an earlier commit and therefore did not include that migration. No remote database changes are part of this test.
