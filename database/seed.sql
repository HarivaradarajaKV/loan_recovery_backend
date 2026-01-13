-- Seed data for Loan Recovery App
-- Run this AFTER schema.sql

-- ============ RESET DATA ============
-- Clean existing data to allow re-running the script
TRUNCATE TABLE transactions, distribution_rules, users, shops RESTART IDENTITY CASCADE;

-- ============ INSERT SAMPLE SHOPS FIRST ============
INSERT INTO shops (shop_code, name, owner_name, location, phone, email, 
  loan_amount, loan_date, interest_rate, tenure, monthly_emi, 
  total_emi_paid, total_amount_paid, outstanding_balance, next_emi_date,
  has_qr_assigned, qr_generated_date, total_collections, total_payouts_received, pending_payout)
VALUES 
(
  'SHOP-001', 'Sharma Electronics', 'Rajesh Sharma', 'Connaught Place, Delhi',
  '9876543210', 'sharma@shop.com',
  500000, '2025-11-01', 12, 24, 23536,
  2, 47072, 452928, '2026-01-05',
  true, '2025-11-02', 245000, 180000, 45000
),
(
  'SHOP-002', 'Gupta Mobiles', 'Amit Gupta', 'Lajpat Nagar, Delhi',
  '9876543211', 'gupta@shop.com',
  300000, '2025-12-01', 12, 18, 18342,
  1, 18342, 281658, '2026-01-01',
  true, '2025-12-02', 156000, 120000, 28000
),
(
  'SHOP-003', 'Singh Hardware', 'Gurpreet Singh', 'Karol Bagh, Delhi',
  '9876543212', 'singh@shop.com',
  750000, '2025-10-01', 10, 36, 24195,
  3, 72585, 677415, '2026-01-01',
  true, '2025-10-05', 380000, 290000, 65000
);

-- ============ INSERT USERS ============
-- Password hashes generated with bcrypt (10 rounds)
-- admin123 hash: $2a$10$8K1p/a0dL1LXMIZoIqPL6.rFMGmBvt1DBXBXvqwTw6JbsXJG6X1Hy
-- demo123 hash: $2a$10$8K1p/a0dL1LXMIZoIqPL6.rFMGmBvt1DBXBXvqwTw6JbsXJG6X1Hy
-- shop123 hash: $2a$10$8K1p/a0dL1LXMIZoIqPL6.rFMGmBvt1DBXBXvqwTw6JbsXJG6X1Hy

-- Admin User (password: admin123)
INSERT INTO users (email, password_hash, name, phone, role, is_active)
VALUES (
  'admin@loanqr.in',
  '$2a$10$AGRoXZCR4L3bB.T.r1Cyu.qlk.6Ads9fRjpX3DJ92XGFJR6rk.BoG',
  'System Admin',
  '9800000000',
  'admin',
  true
);

-- Financier User (password: demo123)
INSERT INTO users (email, password_hash, name, phone, role, is_active)
VALUES (
  'financier@loanqr.in',
  '$2a$10$7PvhvNc.hWCNo7YTJMHye..pwNomSmnnZabtuzGT5rVQDUG5eWY8q',
  'Financier Admin',
  '9800000001',
  'financier',
  true
);

-- Shop Owner 1 (password: shop123) - linked to SHOP-001
INSERT INTO users (email, password_hash, name, phone, role, shop_id, is_active)
SELECT 
  'sharma@shop.com',
  '$2a$10$8.KyTKMGrs8u4TX.V8j7T.75KbOkCcaI/c06zcbRH4As5UDJ.QraG',
  'Rajesh Sharma',
  '9876543210',
  'shopOwner',
  id,
  true
FROM shops WHERE shop_code = 'SHOP-001';

-- Shop Owner 2 (password: shop123) - linked to SHOP-002
INSERT INTO users (email, password_hash, name, phone, role, shop_id, is_active)
SELECT 
  'gupta@shop.com',
  '$2a$10$8.KyTKMGrs8u4TX.V8j7T.75KbOkCcaI/c06zcbRH4As5UDJ.QraG',
  'Amit Gupta',
  '9876543211',
  'shopOwner',
  id,
  true
FROM shops WHERE shop_code = 'SHOP-002';

-- ============ INSERT SAMPLE TRANSACTIONS ============
INSERT INTO transactions (shop_id, amount, type, customer_name, transaction_date, transaction_time, status)
SELECT id, 2500, 'collection', 'Rahul Kumar', CURRENT_DATE, '10:32:00', 'completed'
FROM shops WHERE shop_code = 'SHOP-001';

INSERT INTO transactions (shop_id, amount, type, customer_name, transaction_date, transaction_time, status)
SELECT id, 1200, 'collection', 'Priya Sharma', CURRENT_DATE, '10:15:00', 'completed'
FROM shops WHERE shop_code = 'SHOP-001';

INSERT INTO transactions (shop_id, amount, type, customer_name, transaction_date, transaction_time, status)
SELECT id, 5000, 'collection', 'Amit Singh', CURRENT_DATE, '09:45:00', 'completed'
FROM shops WHERE shop_code = 'SHOP-001';

INSERT INTO transactions (shop_id, amount, type, description, transaction_date, status)
SELECT id, 45000, 'payout', 'Weekly Payout', CURRENT_DATE - INTERVAL '1 day', 'completed'
FROM shops WHERE shop_code = 'SHOP-001';

INSERT INTO transactions (shop_id, amount, type, customer_name, transaction_date, transaction_time, status)
SELECT id, 3200, 'collection', 'Sneha Patel', CURRENT_DATE, '11:00:00', 'completed'
FROM shops WHERE shop_code = 'SHOP-002';
