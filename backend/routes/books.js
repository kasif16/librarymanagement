const express = require('express');
const Book    = require('../models/Book');
const { protect, adminOnly } = require('../middleware/auth');

const router = express.Router();

// GET /api/books
router.get('/', protect, async (req, res) => {
  try {
    const { search, status, category, type } = req.query;
    const filter = {};

    if (status)   filter.status   = status;
    if (category) filter.category = category;
    if (type)     filter.type     = type;

    if (search) {
      filter.$or = [
        { title:    { $regex: search, $options: 'i' } },
        { author:   { $regex: search, $options: 'i' } },
        { category: { $regex: search, $options: 'i' } },
        { bookId:   { $regex: search, $options: 'i' } },
        { publisher:{ $regex: search, $options: 'i' } },
      ];
    }

    const books = await Book.find(filter).sort({ createdAt: -1 });
    res.json(books);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/books/:id
router.get('/:id', protect, async (req, res) => {
  try {
    const book = await Book.findById(req.params.id);
    if (!book) return res.status(404).json({ message: 'Book not found' });
    res.json(book);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/books — admin only
router.post('/', protect, adminOnly, async (req, res) => {
  try {
    const { bookId, title, author, category, type, publisher, year, copies } = req.body;

    if (!bookId || !title || !author || !category)
      return res.status(400).json({ message: 'bookId, title, author and category are required' });

    if (await Book.findOne({ bookId }))
      return res.status(409).json({ message: 'Book ID already exists' });

    const book = await Book.create({
      bookId,
      title,
      author,
      category,
      type:      type      || 'book',
      publisher: publisher || '',
      year:      year      ? parseInt(year)   : undefined,
      copies:    copies    ? parseInt(copies) : 1,
    });

    res.status(201).json(book);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/books/:id — admin only
router.put('/:id', protect, adminOnly, async (req, res) => {
  try {
    const allowed = ['title', 'author', 'category', 'type', 'publisher', 'year', 'copies', 'status'];
    const update  = {};
    allowed.forEach(f => { if (req.body[f] !== undefined) update[f] = req.body[f]; });

    if (!update.title || !update.author || !update.category)
      return res.status(400).json({ message: 'title, author and category are required' });

    const book = await Book.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!book) return res.status(404).json({ message: 'Book not found' });
    res.json(book);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/books/:id — admin only
router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    const book = await Book.findByIdAndDelete(req.params.id);
    if (!book) return res.status(404).json({ message: 'Book not found' });
    res.json({ message: 'Book deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
