-- SpaceSignals only: permit private chat attachments up to 2 GiB.
-- Large transfers use Supabase Storage resumable (TUS) uploads in the client.
-- This does not change ScrollChat, RiverCloud, or any other bucket.
UPDATE storage.buckets
SET file_size_limit = 2147483648
WHERE id = 'signals-private-media';
