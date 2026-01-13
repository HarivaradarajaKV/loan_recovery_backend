/**
 * Distribution Rules Utility Functions
 * Handles daily EMI calculations and distribution logic for all three rule types
 */

/**
 * Get number of days in a specific month
 */
function getDaysInMonth(year, month) {
    return new Date(year, month + 1, 0).getDate();
}

/**
 * Calculate daily EMI based on monthly EMI and current month
 */
function calculateDailyEMI(monthlyEMI) {
    const now = new Date();
    const daysInMonth = getDaysInMonth(now.getFullYear(), now.getMonth());
    return monthlyEMI / daysInMonth;
}

/**
 * Apply distribution rule to a payment
 * @param {Object} shop - Shop object with EMI and tracking data
 * @param {Object} rule - Distribution rule configuration
 * @param {Number} paymentAmount - Amount of customer payment
 * @returns {Object} - { recovery, shopPayout, dailyEMI, remainingDailyEMI, dailyEMImet }
 */
function applyDistributionRule(shop, rule, paymentAmount) {
    const dailyEMI = calculateDailyEMI(shop.monthly_emi);
    const todayRecovered = shop.today_recovered || 0;
    const remainingDailyEMI = Math.max(0, dailyEMI - todayRecovered);

    let recovery = 0;
    let shopPayout = 0;

    // WATERFALL: Daily EMI first, rest to shop
    if (rule.rule_type === 'waterfall') {
        recovery = Math.min(paymentAmount, remainingDailyEMI);
        shopPayout = paymentAmount - recovery;
    }

    // PERCENT SPLIT: Split by percentage UNTIL daily EMI met
    else if (rule.rule_type === 'percentSplit') {
        if (remainingDailyEMI > 0) {
            // Daily EMI not yet met, apply percentage split
            const recoveryFromSplit = (paymentAmount * rule.recovery_percent) / 100;
            const shopPayoutFromSplit = (paymentAmount * rule.shop_percent) / 100;

            recovery = recoveryFromSplit;
            shopPayout = shopPayoutFromSplit;
        } else {
            // Daily EMI already met, 100% to shop
            recovery = 0;
            shopPayout = paymentAmount;
        }
    }

    // FULL SWEEP: 100% to recovery until MONTHLY EMI met
    else if (rule.rule_type === 'fullSweep') {
        const monthlyRecovered = shop.monthly_recovered || 0;
        const remainingMonthlyEMI = Math.max(0, shop.monthly_emi - monthlyRecovered);

        if (remainingMonthlyEMI > 0) {
            // Monthly EMI not yet met, sweep 100% to recovery
            recovery = Math.min(paymentAmount, remainingMonthlyEMI);
            shopPayout = paymentAmount - recovery;
        } else {
            // Monthly EMI already met, 100% to shop
            recovery = 0;
            shopPayout = paymentAmount;
        }
    }

    return {
        recovery: Math.round(recovery * 100) / 100,
        shopPayout: Math.round(shopPayout * 100) / 100,
        dailyEMI: Math.round(dailyEMI * 100) / 100,
        remainingDailyEMI: Math.round(remainingDailyEMI * 100) / 100,
        dailyEMImet: (todayRecovered + recovery) >= dailyEMI
    };
}

module.exports = {
    getDaysInMonth,
    calculateDailyEMI,
    applyDistributionRule
};
