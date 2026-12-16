-- Allow ScrollChat video objects up to 2 GiB in the isolated SpaceSignals storage project.
-- This changes only the per-object limit; it does not change the Supabase plan or storage quota.
update storage.buckets
set file_size_limit = 2147483648
where id = 'scrollchat-media';
