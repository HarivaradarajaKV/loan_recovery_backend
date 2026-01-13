const express = require('express');
const supabase = require('../config/supabase');
const { verifyToken, financierOrAdmin } = require('../middleware/auth.middleware');

const router = express.Router();

// Get transactions for a shop
router.get('/shop/:shopId', verifyToken, async (req, res) => {
    try {
        const { shopId } = req.params;
        const { type, date } = req.query;

        // If shop owner, verify they can only access their own shop
        if (req.user.role === 'shopOwner' && req.user.shopId !== shopId) {
            return res.status(403).json({
                success: false,
                message: 'Access denied'
            });
        }

        let query = supabase
            .from('transactions')
            .select('*')
            .eq('shop_id', shopId)
            .order('created_at', { ascending: false });

        if (type) {
            query = query.eq('type', type);
        }

        if (date) {
            query = query.eq('transaction_date', date);
        }

        const { data: transactions, error } = await query;

        if (error) throw error;

        res.json({
            success: true,
            data: transactions
        });
    } catch (error) {
        console.error('Error fetching transactions:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch transactions'
        });
    }
});

// Get all transactions (Admin/Financier)
router.get('/', verifyToken, financierOrAdmin, async (req, res) => {
    try {
        const { type, date, limit = 50 } = req.query;

        let query = supabase
            .from('transactions')
            .select(`
        *,
        shops:shop_id (id, name, shop_code)
      `)
            .order('created_at', { ascending: false })
            .limit(parseInt(limit));

        if (type) {
            query = query.eq('type', type);
        }

        if (date) {
            query = query.eq('transaction_date', date);
        }

        const { data: transactions, error } = await query;

        if (error) throw error;

        res.json({
            success: true,
            data: transactions
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to fetch transactions'
        });
    }
});

// Record a collection (simulating UPI payment)
router.post('/collection', verifyToken, async (req, res) => {
    try {
        const { shopId, amount, customerName } = req.body;

        if (!shopId || !amount) {
            return res.status(400).json({
                success: false,
                message: 'Shop ID and amount are required'
            });
        }

        // Import distribution utility
        const { applyDistributionRule } = require('../utils/distribution.util');

        // 1. Get shop and distribution rule
        const { data: shop, error: shopError } = await supabase
            .from('shops')
            .select('*')
            .eq('id', shopId)
            .single();

        if (shopError || !shop) {
            return res.status(404).json({
                success: false,
                message: 'Shop not found'
            });
        }

        const { data: rule, error: ruleError } = await supabase
            .from('distribution_rules')
            .select('*')
            .eq('shop_id', shopId)
            .single();

        if (ruleError || !rule) {
            return res.status(404).json({
                success: false,
                message: 'Distribution rule not configured for this shop'
            });
        }

        // 2. Check if new day - reset daily tracking
        const today = new Date().toISOString().split('T')[0];
        const currentMonth = new Date().getMonth();
        const lastResetMonth = shop.last_month_reset ? new Date(shop.last_month_reset).getMonth() : -1;

        if (shop.last_calculation_date !== today) {
            await supabase.from('shops').update({
                today_recovered: 0,
                today_shop_payout: 0,
                last_calculation_date: today
            }).eq('id', shopId);
            shop.today_recovered = 0;
            shop.today_shop_payout = 0;
        }

        // 3. Check if new month - reset monthly tracking (for Full Sweep)
        if (currentMonth !== lastResetMonth) {
            await supabase.from('shops').update({
                monthly_recovered: 0,
                last_month_reset: today
            }).eq('id', shopId);
            shop.monthly_recovered = 0;
        }

        // 4. Apply distribution rule
        const { recovery, shopPayout } = applyDistributionRule(shop, rule, parseFloat(amount));

        // 5. Create transaction with split amounts
        const { data: transaction, error: transError } = await supabase
            .from('transactions')
            .insert({
                shop_id: shopId,
                amount: parseFloat(amount),
                type: 'collection',
                customer_name: customerName,
                recovery_amount: recovery,
                shop_payout_amount: shopPayout,
                status: 'completed',
                transaction_date: today,
                transaction_time: new Date().toTimeString().split(' ')[0]
            })
            .select()
            .single();

        if (transError) throw transError;

        // 6. Update shop with new tracking values
        await supabase.from('shops').update({
            today_recovered: (shop.today_recovered || 0) + recovery,
            today_shop_payout: (shop.today_shop_payout || 0) + shopPayout,
            monthly_recovered: (shop.monthly_recovered || 0) + recovery,
            total_recovered: (shop.total_recovered || 0) + recovery,
            pending_payout: (shop.pending_payout || 0) + shopPayout,
            outstanding_balance: shop.outstanding_balance - recovery,
            total_collections: (shop.total_collections || 0) + parseFloat(amount)
        }).eq('id', shopId);

        res.status(201).json({
            success: true,
            message: 'Collection recorded and distributed',
            data: {
                transaction,
                distribution: {
                    recovery,
                    shopPayout,
                    ruleType: rule.rule_type
                }
            }
        });
    } catch (error) {
        console.error('Error recording collection:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to record collection'
        });
    }
});

// Record a payout (Financier pays shop)
router.post('/payout', verifyToken, financierOrAdmin, async (req, res) => {
    try {
        const { shopId, amount, description, utrNumber } = req.body;

        if (!shopId || !amount) {
            return res.status(400).json({
                success: false,
                message: 'Shop ID and amount are required'
            });
        }

        const { data: transaction, error } = await supabase
            .from('transactions')
            .insert({
                shop_id: shopId,
                amount,
                type: 'payout',
                description: description || 'Weekly Payout',
                utr_number: utrNumber,
                status: 'completed',
                transaction_date: new Date().toISOString().split('T')[0]
            })
            .select()
            .single();

        if (error) throw error;

        // Get current shop data
        const { data: shop, error: shopError } = await supabase
            .from('shops')
            .select('total_payouts_received, pending_payout')
            .eq('id', shopId)
            .single();

        if (shopError) throw shopError;

        // Update shop's total payouts and pending payout
        const { error: updateError } = await supabase
            .from('shops')
            .update({
                total_payouts_received: parseFloat(shop.total_payouts_received || 0) + parseFloat(amount),
                pending_payout: Math.max(0, parseFloat(shop.pending_payout || 0) - parseFloat(amount))
            })
            .eq('id', shopId);

        if (updateError) throw updateError;

        res.status(201).json({
            success: true,
            message: 'Payout recorded',
            data: transaction
        });
    } catch (error) {
        console.error('Error recording payout:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to record payout'
        });
    }
});

// Get transaction summary for a shop
router.get('/summary/:shopId', verifyToken, async (req, res) => {
    try {
        const { shopId } = req.params;

        // Get today's date
        const today = new Date().toISOString().split('T')[0];

        // Get today's collections
        const { data: todayCollections } = await supabase
            .from('transactions')
            .select('amount')
            .eq('shop_id', shopId)
            .eq('type', 'collection')
            .eq('transaction_date', today);

        const todayTotal = todayCollections?.reduce((sum, t) => sum + parseFloat(t.amount), 0) || 0;

        // Get total collections
        const { data: totalCollections } = await supabase
            .from('transactions')
            .select('amount')
            .eq('shop_id', shopId)
            .eq('type', 'collection');

        const total = totalCollections?.reduce((sum, t) => sum + parseFloat(t.amount), 0) || 0;

        // Get total payouts
        const { data: totalPayouts } = await supabase
            .from('transactions')
            .select('amount')
            .eq('shop_id', shopId)
            .eq('type', 'payout');

        const payouts = totalPayouts?.reduce((sum, t) => sum + parseFloat(t.amount), 0) || 0;

        res.json({
            success: true,
            data: {
                todayCollections: todayTotal,
                totalCollections: total,
                totalPayouts: payouts,
                transactionCount: (todayCollections?.length || 0)
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to fetch summary'
        });
    }
});

// Get global summary (Admin/Financier)
router.get('/global-summary', verifyToken, financierOrAdmin, async (req, res) => {
    try {
        const today = new Date().toISOString().split('T')[0];

        // 1. Today's collections (all shops)
        const { data: todayColl } = await supabase
            .from('transactions')
            .select('amount')
            .eq('type', 'collection')
            .eq('transaction_date', today);

        const todayTotal = todayColl?.reduce((sum, t) => sum + parseFloat(t.amount), 0) || 0;

        // 2. Aggregate stats from shops table
        const { data: shops, error: shopsErr } = await supabase
            .from('shops')
            .select('loan_amount, outstanding_balance, pending_payout, total_collections');

        if (shopsErr) throw shopsErr;

        const summary = shops.reduce((acc, shop) => {
            acc.totalLoaned += parseFloat(shop.loan_amount || 0);
            acc.totalOutstanding += parseFloat(shop.outstanding_balance || 0);
            acc.totalPendingPayouts += parseFloat(shop.pending_payout || 0);
            acc.totalCollections += parseFloat(shop.total_collections || 0);
            return acc;
        }, { totalLoaned: 0, totalOutstanding: 0, totalPendingPayouts: 0, totalCollections: 0 });

        res.json({
            success: true,
            data: {
                todayCollections: todayTotal,
                ...summary,
                shopCount: shops.length
            }
        });
    } catch (error) {
        console.error('Global summary error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch global summary'
        });
    }
});

// Get pending settlements (shops with pending payouts)
router.get('/pending-settlements', verifyToken, financierOrAdmin, async (req, res) => {
    try {
        const { data: shops, error } = await supabase
            .from('shops')
            .select('id, shop_code, name, owner_name, pending_payout, phone, email')
            .gt('pending_payout', 0)
            .order('pending_payout', { ascending: false });

        if (error) throw error;

        res.json({
            success: true,
            data: shops || []
        });
    } catch (error) {
        console.error('Pending settlements error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch pending settlements'
        });
    }
});

module.exports = router;
