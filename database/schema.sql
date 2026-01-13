-- Supabase Database Schema for Loan Recovery App
-- Run this SQL in your Supabase SQL Editor

-- ============ SHOPS TABLE (Create first - no dependencies) ============
CREATE TABLE IF NOT EXISTS shops (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  shop_code VARCHAR(20) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  owner_name VARCHAR(255) NOT NULL,
  location VARCHAR(500),
  phone VARCHAR(20),
  email VARCHAR(255),
  is_active BOOLEAN DEFAULT true,
  -- Loan Details
  loan_amount DECIMAL(15,2) DEFAULT 0,
  loan_date DATE,
  interest_rate DECIMAL(5,2) DEFAULT 12,
  tenure INTEGER DEFAULT 100,
  monthly_emi DECIMAL(15,2) DEFAULT 0, -- Deprecated: kept for backward compatibility
  daily_emi DECIMAL(15,2) DEFAULT 0,
  total_emi_paid INTEGER DEFAULT 0,
  total_amount_paid DECIMAL(15,2) DEFAULT 0,
  outstanding_balance DECIMAL(15,2) DEFAULT 0,
  next_emi_date DATE,
  -- QR Details
  has_qr_assigned BOOLEAN DEFAULT false,
  qr_generated_date DATE,
  -- Financials
  total_collections DECIMAL(15,2) DEFAULT 0,
  total_payouts_received DECIMAL(15,2) DEFAULT 0,
  pending_payout DECIMAL(15,2) DEFAULT 0,
  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============ USERS TABLE (Create second - references shops) ============
CREATE TABLE IF NOT EXISTS users (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(255) NOT NULL,
  phone VARCHAR(20),
  role VARCHAR(50) NOT NULL CHECK (role IN ('financier', 'shopOwner', 'admin')),
  shop_id UUID REFERENCES shops(id) ON DELETE SET NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============ TRANSACTIONS TABLE ============
CREATE TABLE IF NOT EXISTS transactions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  shop_id UUID REFERENCES shops(id) ON DELETE CASCADE,
  amount DECIMAL(15,2) NOT NULL,
  type VARCHAR(50) NOT NULL CHECK (type IN ('collection', 'payout', 'emi_deduction')),
  customer_name VARCHAR(255),
  description TEXT,
  utr_number VARCHAR(100),
  status VARCHAR(50) DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'failed')),
  transaction_date DATE DEFAULT CURRENT_DATE,
  transaction_time TIME DEFAULT CURRENT_TIME,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============ DISTRIBUTION RULES TABLE ============
CREATE TABLE IF NOT EXISTS distribution_rules (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  shop_id UUID REFERENCES shops(id) ON DELETE CASCADE UNIQUE,
  rule_type VARCHAR(50) NOT NULL CHECK (rule_type IN ('waterfall', 'percentSplit', 'fullSweep')),
  recovery_percent DECIMAL(5,2),
  shop_percent DECIMAL(5,2),
  sweep_target DECIMAL(15,2),
  reserve_days INTEGER,
  reserve_enabled BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============ QR CODES TABLE ============
CREATE TABLE IF NOT EXISTS qr_codes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  shop_id UUID REFERENCES shops(id) ON DELETE CASCADE,
  qr_type VARCHAR(50) NOT NULL CHECK (qr_type IN ('static', 'dynamic')),
  upi_link TEXT NOT NULL,
  amount DECIMAL(15,2),
  invoice_id VARCHAR(100),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============ INDEXES ============
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_shops_shop_code ON shops(shop_code);
CREATE INDEX IF NOT EXISTS idx_transactions_shop_id ON transactions(shop_id);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(transaction_date);

-- ============ UPDATE TIMESTAMP TRIGGER ============
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_shops_updated_at
  BEFORE UPDATE ON shops
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_rules_updated_at
  BEFORE UPDATE ON distribution_rules
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============ ROW LEVEL SECURITY ============
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE distribution_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE qr_codes ENABLE ROW LEVEL SECURITY;

-- Service role bypass policies
CREATE POLICY "Service role full access users" ON users FOR ALL USING (true);
CREATE POLICY "Service role full access shops" ON shops FOR ALL USING (true);
CREATE POLICY "Service role full access transactions" ON transactions FOR ALL USING (true);
CREATE POLICY "Service role full access distribution_rules" ON distribution_rules FOR ALL USING (true);
CREATE POLICY "Service role full access qr_codes" ON qr_codes FOR ALL USING (true);
