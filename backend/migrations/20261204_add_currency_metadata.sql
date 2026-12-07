BEGIN;

ALTER TABLE startup_profiles
    ADD COLUMN IF NOT EXISTS funding_required_currency VARCHAR(3) NULL,
    ADD COLUMN IF NOT EXISTS annual_revenue_currency VARCHAR(3) NULL;

ALTER TABLE investor_profiles
    ADD COLUMN IF NOT EXISTS min_investment_currency VARCHAR(3) NULL,
    ADD COLUMN IF NOT EXISTS max_investment_currency VARCHAR(3) NULL;

COMMIT;
