const express = require('express');
const bcrypt = require('bcryptjs');
const supabase = require('../config/supabase');
const { verifyToken, adminOnly } = require('../middleware/auth.middleware');

const router = express.Router();

// Get all users (Admin only)
router.get('/', verifyToken, adminOnly, async (req, res) => {
    try {
        const { role } = req.query;

        let query = supabase
            .from('users')
            .select('id, email, name, phone, role, shop_id, is_active, created_at')
            .order('created_at', { ascending: false });

        if (role) {
            query = query.eq('role', role);
        }

        const { data: users, error } = await query;

        if (error) throw error;

        res.json({
            success: true,
            data: users
        });
    } catch (error) {
        console.error('Error fetching users:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch users'
        });
    }
});

// Get single user
router.get('/:id', verifyToken, adminOnly, async (req, res) => {
    try {
        const { data: user, error } = await supabase
            .from('users')
            .select('id, email, name, phone, role, shop_id, is_active, created_at')
            .eq('id', req.params.id)
            .single();

        if (error || !user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        res.json({
            success: true,
            data: user
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to fetch user'
        });
    }
});

// Create user (Admin only)
router.post('/', verifyToken, adminOnly, async (req, res) => {
    try {
        const { email, password, name, phone, role, shopId } = req.body;

        if (!email || !password || !name || !role) {
            return res.status(400).json({
                success: false,
                message: 'Email, password, name, and role are required'
            });
        }

        // Check if email exists
        const { data: existing } = await supabase
            .from('users')
            .select('id')
            .eq('email', email.toLowerCase())
            .single();

        if (existing) {
            return res.status(400).json({
                success: false,
                message: 'Email already registered'
            });
        }

        // Hash password
        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(password, salt);

        const { data: user, error } = await supabase
            .from('users')
            .insert({
                email: email.toLowerCase(),
                password_hash: passwordHash,
                name,
                phone,
                role,
                shop_id: shopId || null,
                is_active: true
            })
            .select('id, email, name, phone, role, shop_id, is_active, created_at')
            .single();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: 'User created successfully',
            data: user
        });
    } catch (error) {
        console.error('Error creating user:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create user'
        });
    }
});

// Update user (Admin only)
router.put('/:id', verifyToken, adminOnly, async (req, res) => {
    try {
        const { name, phone, role, shopId, isActive, password } = req.body;

        const updates = {};
        if (name) updates.name = name;
        if (phone) updates.phone = phone;
        if (role) updates.role = role;
        if (shopId !== undefined) updates.shop_id = shopId;
        if (isActive !== undefined) updates.is_active = isActive;

        // Update password if provided
        if (password) {
            const salt = await bcrypt.genSalt(10);
            updates.password_hash = await bcrypt.hash(password, salt);
        }

        const { data: user, error } = await supabase
            .from('users')
            .update(updates)
            .eq('id', req.params.id)
            .select('id, email, name, phone, role, shop_id, is_active, created_at')
            .single();

        if (error) throw error;

        res.json({
            success: true,
            message: 'User updated successfully',
            data: user
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to update user'
        });
    }
});

// Delete user (Admin only)
router.delete('/:id', verifyToken, adminOnly, async (req, res) => {
    try {
        // Prevent self-deletion
        if (req.params.id === req.user.id) {
            return res.status(400).json({
                success: false,
                message: 'Cannot delete your own account'
            });
        }

        const { error } = await supabase
            .from('users')
            .delete()
            .eq('id', req.params.id);

        if (error) throw error;

        res.json({
            success: true,
            message: 'User deleted successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to delete user'
        });
    }
});

module.exports = router;
