const express = require('express');
const supabase = require('../config/supabase');
const { verifyToken, financierOrAdmin, adminOnly } = require('../middleware/auth.middleware');

const router = express.Router();

// Generate shop code - finds next available code
const generateShopCode = async () => {
    try {
        // Get all existing shop codes
        const { data: shops, error } = await supabase
            .from('shops')
            .select('shop_code')
            .order('shop_code', { ascending: false });

        if (error) throw error;

        // If no shops exist, start with SHOP-001
        if (!shops || shops.length === 0) {
            return 'SHOP-001';
        }

        // Extract numbers from shop codes and find the maximum
        const existingNumbers = shops
            .map(shop => {
                const match = shop.shop_code.match(/SHOP-(\d+)/);
                return match ? parseInt(match[1], 10) : 0;
            })
            .filter(num => num > 0);

        // Get the next number
        const maxNumber = existingNumbers.length > 0 ? Math.max(...existingNumbers) : 0;
        const nextNumber = maxNumber + 1;

        return `SHOP-${String(nextNumber).padStart(3, '0')}`;
    } catch (error) {
        console.error('Error generating shop code:', error);
        // Fallback to timestamp-based code if there's an error
        return `SHOP-${Date.now().toString().slice(-6)}`;
    }
};

// Calculate Daily EMI
const calculateEMI = (principal, rate, days) => {
    const dailyRate = rate / 365 / 100;
    const emi = principal * dailyRate * Math.pow(1 + dailyRate, days) / (Math.pow(1 + dailyRate, days) - 1);
    return Math.round(emi * 100) / 100;
};

// Get all shops (Financier/Admin)
router.get('/', verifyToken, financierOrAdmin, async (req, res) => {
    try {
        const { data: shops, error } = await supabase
            .from('shops')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) throw error;

        res.json({
            success: true,
            data: shops
        });
    } catch (error) {
        console.error('Error fetching shops:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch shops'
        });
    }
});

// Get single shop
router.get('/:id', verifyToken, async (req, res) => {
    try {
        const { data: shop, error } = await supabase
            .from('shops')
            .select('*')
            .eq('id', req.params.id)
            .single();

        if (error || !shop) {
            return res.status(404).json({
                success: false,
                message: 'Shop not found'
            });
        }

        res.json({
            success: true,
            data: shop
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to fetch shop'
        });
    }
});

// Create shop (Admin only)
router.post('/', verifyToken, adminOnly, async (req, res) => {
    try {
        const {
            name,
            ownerName,
            location,
            phone,
            email,
            loanAmount,
            interestRate = 12,
            tenure = 100
        } = req.body;

        if (!name || !ownerName) {
            return res.status(400).json({
                success: false,
                message: 'Name and owner name are required'
            });
        }

        const shopCode = await generateShopCode();
        const dailyEmi = loanAmount ? calculateEMI(loanAmount, interestRate, tenure) : 0;

        // Calculate next EMI date (1 day from now)
        const nextEmiDate = new Date();
        nextEmiDate.setDate(nextEmiDate.getDate() + 1);

        const { data: shop, error } = await supabase
            .from('shops')
            .insert({
                shop_code: shopCode,
                name,
                owner_name: ownerName,
                location,
                phone,
                email,
                loan_amount: loanAmount || 0,
                loan_date: loanAmount ? new Date().toISOString().split('T')[0] : null,
                interest_rate: interestRate,
                tenure,
                daily_emi: dailyEmi,
                outstanding_balance: loanAmount || 0,
                next_emi_date: loanAmount ? nextEmiDate.toISOString().split('T')[0] : null,
                is_active: true
            })
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: 'Shop created successfully',
            data: shop
        });
    } catch (error) {
        console.error('Error creating shop:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create shop'
        });
    }
});

// Update shop (Admin/Financier)
router.put('/:id', verifyToken, financierOrAdmin, async (req, res) => {
    try {
        const updates = req.body;

        // Recalculate EMI if loan details changed
        if (updates.loanAmount && updates.interestRate && updates.tenure) {
            updates.daily_emi = calculateEMI(
                updates.loanAmount,
                updates.interestRate,
                updates.tenure
            );
        }

        const { data: shop, error } = await supabase
            .from('shops')
            .update(updates)
            .eq('id', req.params.id)
            .select()
            .single();

        if (error) throw error;

        res.json({
            success: true,
            message: 'Shop updated successfully',
            data: shop
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to update shop'
        });
    }
});

// Update loan details (Admin/Financier)
router.put('/:id/loan', verifyToken, financierOrAdmin, async (req, res) => {
    try {
        const {
            loanAmount,
            interestRate,
            tenure,
            loanDate,
            outstandingBalance
        } = req.body;

        // Validate inputs
        if (loanAmount !== undefined && loanAmount < 0) {
            return res.status(400).json({
                success: false,
                message: 'Loan amount must be non-negative'
            });
        }

        if (interestRate !== undefined && (interestRate < 0 || interestRate > 100)) {
            return res.status(400).json({
                success: false,
                message: 'Interest rate must be between 0 and 100'
            });
        }

        if (tenure !== undefined && tenure <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Tenure must be greater than 0'
            });
        }

        // Get current shop data
        const { data: currentShop, error: fetchError } = await supabase
            .from('shops')
            .select('*')
            .eq('id', req.params.id)
            .single();

        if (fetchError || !currentShop) {
            return res.status(404).json({
                success: false,
                message: 'Shop not found'
            });
        }

        // Prepare update payload
        const updates = {};

        // Update loan amount
        if (loanAmount !== undefined) {
            updates.loan_amount = loanAmount;
            if (loanAmount > 0 && !currentShop.loan_date) {
                updates.loan_date = new Date().toISOString().split('T')[0];
            }
        }

        // Update interest rate
        if (interestRate !== undefined) {
            updates.interest_rate = interestRate;
        }

        // Update tenure
        if (tenure !== undefined) {
            updates.tenure = tenure;
        }

        // Update loan date
        if (loanDate !== undefined) {
            updates.loan_date = loanDate;
        }

        // Update outstanding balance
        if (outstandingBalance !== undefined) {
            updates.outstanding_balance = outstandingBalance;
        }

        // Recalculate EMI if any loan parameter changed
        const finalLoanAmount = loanAmount !== undefined ? loanAmount : currentShop.loan_amount;
        const finalInterestRate = interestRate !== undefined ? interestRate : currentShop.interest_rate;
        const finalTenure = tenure !== undefined ? tenure : currentShop.tenure;

        if (loanAmount !== undefined || interestRate !== undefined || tenure !== undefined) {
            if (finalLoanAmount > 0 && finalInterestRate > 0 && finalTenure > 0) {
                updates.daily_emi = calculateEMI(finalLoanAmount, finalInterestRate, finalTenure);
            } else {
                updates.daily_emi = 0;
            }
        }

        // Update next EMI date if loan date changed
        if (loanDate !== undefined && loanDate) {
            const nextEmiDate = new Date(loanDate);
            nextEmiDate.setDate(nextEmiDate.getDate() + 1);
            updates.next_emi_date = nextEmiDate.toISOString().split('T')[0];
        }

        // Perform update
        const { data: updatedShop, error: updateError } = await supabase
            .from('shops')
            .update(updates)
            .eq('id', req.params.id)
            .select()
            .single();

        if (updateError) throw updateError;

        res.json({
            success: true,
            message: 'Loan details updated successfully',
            data: updatedShop
        });
    } catch (error) {
        console.error('Error updating loan:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update loan details'
        });
    }
});

// Delete shop (Admin only)
router.delete('/:id', verifyToken, adminOnly, async (req, res) => {
    try {
        const { error } = await supabase
            .from('shops')
            .delete()
            .eq('id', req.params.id);

        if (error) throw error;

        res.json({
            success: true,
            message: 'Shop deleted successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to delete shop'
        });
    }
});

// Assign QR to shop (Financier)
router.post('/:id/assign-qr', verifyToken, financierOrAdmin, async (req, res) => {
    try {
        const { data: shop, error } = await supabase
            .from('shops')
            .update({
                has_qr_assigned: true,
                qr_generated_date: new Date().toISOString().split('T')[0]
            })
            .eq('id', req.params.id)
            .select()
            .single();

        if (error) throw error;

        res.json({
            success: true,
            message: 'QR assigned successfully',
            data: shop
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to assign QR'
        });
    }
});

// Distribution Rules
router.get('/:id/distribution-rules', verifyToken, financierOrAdmin, async (req, res) => {
    try {
        const { data: rule, error } = await supabase
            .from('distribution_rules')
            .select('*')
            .eq('shop_id', req.params.id)
            .single();

        if (error && error.code !== 'PGRST116') throw error; // PGRST116 is 'no rows found'

        res.json({
            success: true,
            data: rule || null
        });
    } catch (error) {
        console.error('Error fetching distribution rules:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch distribution rules'
        });
    }
});

router.post('/:id/distribution-rules', verifyToken, financierOrAdmin, async (req, res) => {
    try {
        const {
            rule_type,
            recovery_percent,
            shop_percent,
            sweep_target,
            reserve_days,
            reserve_enabled
        } = req.body;

        // Validate rule_type
        if (!['waterfall', 'percentSplit', 'fullSweep'].includes(rule_type)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid rule_type. Must be waterfall, percentSplit, or fullSweep'
            });
        }

        // Prepare base payload
        const payload = {
            shop_id: req.params.id,
            rule_type,
            reserve_days: reserve_days || 3,
            reserve_enabled: reserve_enabled || false,
            updated_at: new Date()
        };

        // Add rule-specific parameters and validation
        if (rule_type === 'waterfall') {
            // Waterfall: recovery_percent represents EMI target percentage
            payload.recovery_percent = recovery_percent || 100;
            payload.shop_percent = null;
            payload.sweep_target = null;
        } else if (rule_type === 'percentSplit') {
            // Percent Split: both percentages required
            if (!recovery_percent || !shop_percent) {
                return res.status(400).json({
                    success: false,
                    message: 'recovery_percent and shop_percent are required for percentSplit rule'
                });
            }
            const total = parseFloat(recovery_percent) + parseFloat(shop_percent);
            if (Math.abs(total - 100) > 0.01) {
                return res.status(400).json({
                    success: false,
                    message: 'recovery_percent and shop_percent must sum to 100'
                });
            }
            payload.recovery_percent = recovery_percent;
            payload.shop_percent = shop_percent;
            payload.sweep_target = null;
        } else if (rule_type === 'fullSweep') {
            // Full Sweep: sweep_target required
            if (!sweep_target) {
                return res.status(400).json({
                    success: false,
                    message: 'sweep_target is required for fullSweep rule'
                });
            }
            payload.sweep_target = sweep_target;
            payload.recovery_percent = null;
            payload.shop_percent = null;
        }

        const { data: rule, error } = await supabase
            .from('distribution_rules')
            .upsert(payload, { onConflict: 'shop_id' })
            .select()
            .single();

        if (error) throw error;

        res.json({
            success: true,
            message: 'Distribution rule saved successfully',
            data: rule
        });
    } catch (error) {
        console.error('Error saving distribution rules:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to save distribution rules'
        });
    }
});

module.exports = router;
