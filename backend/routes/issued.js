const express = require('express');
const IssuedBook = require('../models/IssuedBook');
const Book = require('../models/Book');
const User = require('../models/User');
const { protect, adminOnly } = require('../middleware/auth');

const router = express.Router();

const FINE_PER_DAY = 2;

const markOverdue = async () => {
  await IssuedBook.updateMany(
    { status: 'issued', dueDate: { $lt: new Date() } },
    { $set: { status: 'overdue' } }
  );
};

const calcFine = (dueDate, returnDate) => {
  const due = new Date(dueDate);
  const ret = new Date(returnDate);
  const msDay = 1000 * 60 * 60 * 24;
  const days = Math.max(0, Math.ceil((ret - due) / msDay));
  return { daysLate: days, fineAmount: days * FINE_PER_DAY };
};

router.get('/', protect, async (req, res) => {
  try {
    await markOverdue();
    const filter = req.user.role === 'student' ? { student: req.user._id } : {};
    const { search, status } = req.query;

    if (status) filter.status = status;

    let records = await IssuedBook.find(filter).sort({ createdAt: -1 });

    if (search) {
      const q = search.toLowerCase();
      records = records.filter(record =>
        record.book?.title.toLowerCase().includes(q) ||
        record.student?.name.toLowerCase().includes(q) ||
        record.student?.userId.toLowerCase().includes(q) ||
        record.book?.bookId.toLowerCase().includes(q)
      );
    }

    res.json(records);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get('/stats', protect, adminOnly, async (req, res) => {
  try {
    await markOverdue();
    const [totalBooks, totalStudents, issuedCount, overdueCount, totalFineCollected] = await Promise.all([
      Book.countDocuments(),
      User.countDocuments({ role: 'student' }),
      IssuedBook.countDocuments({ status: { $in: ['issued', 'overdue'] } }),
      IssuedBook.countDocuments({ status: 'overdue' }),
      IssuedBook.aggregate([
        { $match: { finePaid: true } },
        { $group: { _id: null, total: { $sum: '$fineAmount' } } },
      ]),
    ]);

    res.json({
      totalBooks,
      totalStudents,
      issuedCount,
      overdueCount,
      totalFineCollected: totalFineCollected[0]?.total || 0,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get('/fine/report', protect, adminOnly, async (req, res) => {
  try {
    await markOverdue();
    const records = await IssuedBook.find({ fineAmount: { $gt: 0 } }).sort({ createdAt: -1 });
    res.json(records);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get('/:id', protect, async (req, res) => {
  try {
    const record = await IssuedBook.findById(req.params.id);
    if (!record) return res.status(404).json({ message: 'Record not found' });

    if (req.user.role === 'student' && record.student?._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }

    res.json(record);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/', protect, async (req, res) => {
  try {
    const { bookId, studentId, dueDate, issuedOn, remarks } = req.body;
    const effectiveStudentId = req.user.role === 'student' ? req.user._id : studentId;

    if (!bookId || !effectiveStudentId || !dueDate) {
      return res.status(400).json({ message: 'bookId, studentId and dueDate are required' });
    }

    const issueDate = issuedOn ? new Date(issuedOn) : new Date();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (issueDate < today) {
      return res.status(400).json({ message: 'Issue date cannot be earlier than today' });
    }

    const due = new Date(dueDate);
    const maxDue = new Date(issueDate);
    maxDue.setDate(maxDue.getDate() + 15);
    if (due > maxDue) {
      return res.status(400).json({ message: 'Return date cannot exceed 15 days from issue date' });
    }

    const book = await Book.findById(bookId);
    if (!book) return res.status(404).json({ message: 'Book not found' });
    if (book.status !== 'available') return res.status(400).json({ message: 'Book is not available' });

    const student = await User.findById(effectiveStudentId);
    if (!student || student.role !== 'student') return res.status(404).json({ message: 'Student not found' });
    if (req.user.role === 'student' && student._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Students can only issue books for themselves' });
    }
    if (student.membershipStatus === 'Cancelled') {
      return res.status(400).json({ message: 'Student membership is cancelled' });
    }
    if (student.membershipEnd && new Date(student.membershipEnd) < new Date()) {
      return res.status(400).json({ message: 'Student membership has expired' });
    }

    book.status = 'issued';
    await book.save();

    const record = await IssuedBook.create({
      book: bookId,
      student: effectiveStudentId,
      issuedOn: issueDate,
      dueDate: due,
      remarks: remarks || '',
    });

    const populated = await IssuedBook.findById(record._id);
    res.status(201).json(populated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put('/:id/return', protect, async (req, res) => {
  try {
    const record = await IssuedBook.findById(req.params.id);
    if (!record) return res.status(404).json({ message: 'Record not found' });
    if (record.status === 'returned') return res.status(400).json({ message: 'Book already returned' });
    if (req.user.role === 'student' && record.student?._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Students can only return their own issued books' });
    }

    const { actualReturnDate, finePaid, remarks } = req.body;
    const returnDate = actualReturnDate ? new Date(actualReturnDate) : new Date();
    const { daysLate, fineAmount } = calcFine(record.dueDate, returnDate);

    if (fineAmount > 0 && !finePaid) {
      return res.status(400).json({
        message: `A fine of Rs.${fineAmount} is pending (${daysLate} day(s) late). Mark fine as paid to complete return.`,
        fineAmount,
        daysLate,
      });
    }

    record.status = 'returned';
    record.returnedOn = new Date();
    record.actualReturnDate = returnDate;
    record.fineAmount = fineAmount;
    record.finePaid = fineAmount > 0;
    if (remarks !== undefined) record.remarks = remarks;

    await record.save();
    await Book.findByIdAndUpdate(record.book, { status: 'available' });

    const updated = await IssuedBook.findById(record._id);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put('/:id/fine', protect, adminOnly, async (req, res) => {
  try {
    const { finePaid } = req.body;
    const record = await IssuedBook.findByIdAndUpdate(
      req.params.id,
      { finePaid },
      { new: true }
    );
    if (!record) return res.status(404).json({ message: 'Record not found' });
    res.json(record);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
