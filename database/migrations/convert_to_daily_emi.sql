-- Migration: Convert from Monthly EMI to Daily EMI
-- This migration updates the shops table to use daily_emi instead of monthly_emi
-- and changes the default tenure from 24 months to 100 days

-- Step 1: Add new daily_emi column
ALTER TABLE shops ADD COLUMN IF NOT EXISTS daily_emi DECIMAL(15,2) DEFAULT 0;

-- Step 2: Migrate existing data (if you have existing shops with monthly_emi)
-- This is a one-time data migration - you may need to recalculate based on your business logic
-- For now, we'll just copy the monthly_emi value to daily_emi as a placeholder
UPDATE shops SET daily_emi = monthly_emi WHERE daily_emi = 0 AND monthly_emi > 0;

-- Step 3: Update default tenure from 24 to 100
ALTER TABLE shops ALTER COLUMN tenure SET DEFAULT 100;

-- Step 4: (Optional) Drop the old monthly_emi column after confirming everything works
-- Uncomment the line below only after you've verified the migration is successful
-- ALTER TABLE shops DROP COLUMN monthly_emi;

-- Note: The monthly_emi column is kept for backward compatibility
-- The application will now use daily_emi as the primary field
-- You can remove monthly_emi once you're confident everything is working correctly
