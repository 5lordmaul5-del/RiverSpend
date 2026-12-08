# RiverSpendShop schema baseline

The isolated RiverDev migration `20261010140000_rs_shop_core_foundation.sql` reconstructs the `products`, `orders`, and `order_items` table definitions from a read-only inspection of the existing Supabase catalog (column types/defaults/nullability, constraints, foreign keys, and RLS policies). No production rows or secrets were copied. The migration is intended only to make a clean local database replay the existing repository migrations in timestamp order.

The local migration replay remains the required validation. Do not apply this baseline to the live project as part of the smoke test.
