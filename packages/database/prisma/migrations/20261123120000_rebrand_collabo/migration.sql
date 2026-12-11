-- Rebrand: InfluenceHub → COLLABO. Updates the stored platform legal name used on new invoices
-- only where it still holds the old placeholder; issued invoices keep their original snapshot.
UPDATE platform_settings
SET value = jsonb_set(value::jsonb, '{legalName}', to_jsonb(replace(value->>'legalName', 'InfluenceHub', 'COLLABO'))), "updatedAt" = now()
WHERE key = 'platform' AND value->>'legalName' LIKE 'InfluenceHub%';
