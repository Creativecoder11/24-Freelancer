-- 0008: crypto transaction IDs and wallet addresses have no length rule (client request, Dec 2026).
-- varchar(120) → text is a metadata-only change in PostgreSQL (no table rewrite); indexes are kept.
-- The API still refuses anything over 500 characters or containing spaces.
ALTER TABLE deposits ALTER COLUMN tx_hash TYPE text;
ALTER TABLE deposits ALTER COLUMN provider_payment_id TYPE text;
ALTER TABLE withdrawals ALTER COLUMN provider_trx_id TYPE text;
