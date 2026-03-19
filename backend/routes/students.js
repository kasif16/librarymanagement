const express = require('express');
const bcrypt  = require('bcryptjs');
const User    = require('../models/User');
const { protect, adminOnly } = require('../middleware/auth');

const router = express.Router();

// GET /api/students — admin gets all, student can only look up by exact userId
router.get('/', protect, async (req, res) => {
  try {
    const { search } = req.query;

    // Students can only search by exact userId (for book issue self-lookup)
    if (req.user.role === 'student') {
      if (!search) return res.json([]);
      const student = await User.findOne({ userId: search, role: 'student' }).select('-password');
      return res.json(student ? [student] : []);
    }

    // Admin: full search
    const filter = { role: 'student' };
    if (search) {
      filter.$or = [
        { name:   { $regex: search, $options: 'i' } },
        { userId: { $regex: search, $options: 'i' } },
        { email:  { $regex: search, $options: 'i' } },
        { phone:  { $regex: search, $options: 'i' } },
      ];
    }
    const students = await User.find(filter).select('-password').sort({ createdAt: -1 });
    res.json(students);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/students/:id — admin only
router.get('/:id', protect, adminOnly, async (req, res) => {
  try {
    const student = await User.findOne({ _id: req.params.id, role: 'student' }).select('-password');
    if (!student) return res.status(404).json({ message: 'Student not found' });
    res.json(student);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/students — admin only
router.post('/', protect, adminOnly, async (req, res) => {
  try {
    const { userId, name, email, password, phone, address, membershipDurationMonths } = req.body;

    if (!userId || !name || !email || !password)
      return res.status(400).json({ message: 'userId, name, email and password are required' });

    if (await User.findOne({ $or: [{ userId }, { email }] }))
      return res.status(409).json({ message: 'User ID or email already exists' });

    // Calculate membership end date
    const membershipStart = new Date();
    const membershipEnd   = new Date(membershipStart);
    membershipEnd.setMonth(membershipEnd.getMonth() + (parseInt(membershipDurationMonths) || 6));

    const student = await User.create({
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
      message: 'Student created',
      student: {
        id:               student._id,
        userId:           student.userId,
        name:             student.name,
        email:            student.email,
        membershipStatus: student.membershipStatus,
        membershipStart:  student.membershipStart,
        membershipEnd:    student.membershipEnd,
      },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/students/:id — admin only
router.put('/:id', protect, adminOnly, async (req, res) => {
  try {
    const allowed = ['name', 'email', 'phone', 'address', 'membershipStatus', 'membershipStart', 'membershipEnd'];
    const update  = {};
    allowed.forEach(f => { if (req.body[f] !== undefined) update[f] = req.body[f]; });

    if (req.body.password) {
      update.password = await bcrypt.hash(req.body.password, 10);
    }

    // Auto-expire membership if end date passed
    if (update.membershipEnd) {
      const endDate = new Date(update.membershipEnd);
      if (endDate < new Date() && update.membershipStatus !== 'Cancelled') {
        update.membershipStatus = 'Expired';
      }
    }

    const student = await User.findOneAndUpdate(
      { _id: req.params.id },
      update,
      { new: true, runValidators: true }
    ).select('-password');

    if (!student) return res.status(404).json({ message: 'Student not found' });
    res.json(student);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/students/:id — admin only
router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    const student = await User.findOneAndDelete({ _id: req.params.id, role: 'student' });
    if (!student) return res.status(404).json({ message: 'Student not found' });
    res.json({ message: 'Student deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
