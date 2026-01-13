-- Distribution Rules: Add daily and monthly tracking columns

-- Add daily tracking columns to shops table
ALTER TABLE shops ADD COLUMN IF NOT EXISTS daily_emi DECIMAL(15,2) DEFAULT 0;
ALTER TABLE shops ADD COLUMN IF NOT EXISTS today_recovered DECIMAL(15,2) DEFAULT 0;
ALTER TABLE shops ADD COLUMN IF NOT EXISTS today_shop_payout DECIMAL(15,2) DEFAULT 0;
ALTER TABLE shops ADD COLUMN IF NOT EXISTS last_calculation_date DATE;

-- Add monthly tracking columns to shops table (for Full Sweep)
ALTER TABLE shops ADD COLUMN IF NOT EXISTS monthly_recovered DECIMAL(15,2) DEFAULT 0;
ALTER TABLE shops ADD COLUMN IF NOT EXISTS last_month_reset DATE;

-- Add split tracking columns to transactions table
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS recovery_amount DECIMAL(15,2) DEFAULT 0;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS shop_payout_amount DECIMAL(15,2) DEFAULT 0;
