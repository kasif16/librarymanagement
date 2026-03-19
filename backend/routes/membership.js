const express = require('express');
const User    = require('../models/User');
const { protect, adminOnly } = require('../middleware/auth');

const router = express.Router();

// ── Helper: auto-expire memberships ──
const autoExpire = async () => {
  await User.updateMany(
    { role: 'student', membershipStatus: 'Active', membershipEnd: { $lt: new Date() } },
    { $set: { membershipStatus: 'Expired' } }
  );
};

// ── GET /api/membership — list all memberships (admin) ──
router.get('/', protect, adminOnly, async (req, res) => {
  try {
    await autoExpire();
    const { search, status } = req.query;
    const filter = { role: 'student' };
    if (status) filter.membershipStatus = status;
    if (search) {
      filter.$or = [
        { name:   { $regex: search, $options: 'i' } },
        { userId: { $regex: search, $options: 'i' } },
        { email:  { $regex: search, $options: 'i' } },
      ];
    }
    const members = await User.find(filter)
      .select('-password')
      .sort({ membershipEnd: 1 });
    res.json(members);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ── GET /api/membership/stats ──
router.get('/stats', protect, adminOnly, async (req, res) => {
  try {
    await autoExpire();
    const [active, expired, cancelled] = await Promise.all([
      User.countDocuments({ role: 'student', membershipStatus: 'Active'    }),
      User.countDocuments({ role: 'student', membershipStatus: 'Expired'   }),
      User.countDocuments({ role: 'student', membershipStatus: 'Cancelled' }),
    ]);
    res.json({ active, expired, cancelled, total: active + expired + cancelled });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ── GET /api/membership/:userId — lookup by userId string ──
router.get('/:userId', protect, adminOnly, async (req, res) => {
  try {
    await autoExpire();
    const member = await User.findOne({ userId: req.params.userId, role: 'student' }).select('-password');
    if (!member) return res.status(404).json({ message: 'Member not found' });
    res.json(member);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ── POST /api/membership — create new membership (same as add-membership page) ──
router.post('/', protect, adminOnly, async (req, res) => {
  try {
    const { userId, name, email, password, phone, address, membershipDurationMonths } = req.body;

    if (!userId || !name || !email || !password)
      return res.status(400).json({ message: 'userId, name, email and password are all required' });

    if (await User.findOne({ $or: [{ userId }, { email }] }))
      return res.status(409).json({ message: 'User ID or email already exists' });

    const months          = parseInt(membershipDurationMonths) || 6;
    const membershipStart = new Date();
    const membershipEnd   = new Date(membershipStart);
    membershipEnd.setMonth(membershipEnd.getMonth() + months);

    const member = await User.create({
      userId,
      name,
      email,
      password,
      role:             'student',
      phone:            phone   || '',
      address:          address || '',
      membershipStatus: 'Active',
      membershipStart,
      membershipEnd,
    });

    res.status(201).json({
      message: 'Membership created',
      member: {
        id:               member._id,
        userId:           member.userId,
        name:             member.name,
        email:            member.email,
        membershipStatus: member.membershipStatus,
        membershipStart:  member.membershipStart,
        membershipEnd:    member.membershipEnd,
      },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ── PUT /api/membership/:id/extend — extend membership ──
router.put('/:id/extend', protect, adminOnly, async (req, res) => {
  try {
    const { months } = req.body;
    const extMonths  = parseInt(months) || 6;

    const member = await User.findById(req.params.id);
    if (!member) return res.status(404).json({ message: 'Member not found' });

    // Extend from current end date (or today if expired)
    const baseDate = member.membershipEnd && new Date(member.membershipEnd) > new Date()
      ? new Date(member.membershipEnd)
      : new Date();

    const newEnd = new Date(baseDate);
    newEnd.setMonth(newEnd.getMonth() + extMonths);

    member.membershipEnd    = newEnd;
    member.membershipStatus = 'Active';
    await member.save();

    const updated = await User.findById(member._id).select('-password');
    res.json({ message: `Membership extended by ${extMonths} month(s)`, member: updated });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ── PUT /api/membership/:id/cancel — cancel membership ──
router.put('/:id/cancel', protect, adminOnly, async (req, res) => {
  try {
    const member = await User.findByIdAndUpdate(
      req.params.id,
      { membershipStatus: 'Cancelled' },
      { new: true }
    ).select('-password');
    if (!member) return res.status(404).json({ message: 'Member not found' });
    res.json({ message: 'Membership cancelled', member });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
