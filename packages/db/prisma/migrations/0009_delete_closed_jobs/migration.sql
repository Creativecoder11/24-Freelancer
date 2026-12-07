-- 0009: a published job can be deleted (soft delete, deleted_at) once it is closed and every
-- submission on it is decided. Employers delete from My jobs (the API closes a running job in the
-- same step); admins already had a delete action that this constraint blocked.
-- Submissions, ledger rows and audit history stay; the job only leaves every list.
ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_delete_ck;
ALTER TABLE jobs ADD CONSTRAINT jobs_delete_ck CHECK (deleted_at IS NULL OR status IN ('draft', 'completed', 'cancelled'));
