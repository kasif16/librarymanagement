require('dotenv').config();
const express   = require('express');
const cors      = require('cors');
const connectDB = require('./config/db');

const app = express();

// ── Middleware ──
app.use(cors({ origin: '*' }));
app.use(express.json());

// ── Routes ──
app.use('/api/auth',       require('./routes/auth'));
app.use('/api/books',      require('./routes/books'));
app.use('/api/students',   require('./routes/students'));
app.use('/api/issued',     require('./routes/issued'));
app.use('/api/membership', require('./routes/membership'));

// ── Health check ──
app.get('/', (req, res) => res.json({ message: 'Library Management API is running ✅' }));

// ── Global error handler ──
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: err.message || 'Internal Server Error' });
});

// ── Seed default data on first run ──
const seedData = async () => {
  const User = require('./models/User');
  const Book = require('./models/Book');

  // Admin
  if (!(await User.findOne({ userId: 'admin' }))) {
    await User.create({
      userId:   'admin',
      name:     'Administrator',
      email:    'admin@library.com',
      password: 'admin123',
      role:     'admin',
    });
    console.log('✅ Admin seeded       → userId: admin     | password: admin123');
  }

  // Default student
  if (!(await User.findOne({ userId: 'S001' }))) {
    const membershipStart = new Date();
    const membershipEnd   = new Date();
    membershipEnd.setMonth(membershipEnd.getMonth() + 6);

    await User.create({
      userId:           'S001',
      name:             'Alice Johnson',
      email:            'alice@example.com',
      password:         'student123',
      role:             'student',
      phone:            '9876543210',
      address:          '123 Main Street, City',
      membershipStatus: 'Active',
      membershipStart,
      membershipEnd,
    });
    console.log('✅ Student seeded     → userId: S001      | password: student123');
  }

  // Sample books
  if ((await Book.countDocuments()) === 0) {
    await Book.insertMany([
      { bookId: 'B001', title: 'The Great Gatsby',        author: 'F. Scott Fitzgerald', category: 'Fiction',  type: 'book',  publisher: 'Scribner',          year: 1925, copies: 3 },
      { bookId: 'B002', title: 'To Kill a Mockingbird',   author: 'Harper Lee',          category: 'Fiction',  type: 'book',  publisher: 'J.B. Lippincott',   year: 1960, copies: 2 },
      { bookId: 'B003', title: 'A Brief History of Time', author: 'Stephen Hawking',     category: 'Science',  type: 'book',  publisher: 'Bantam Books',       year: 1988, copies: 2 },
      { bookId: 'B004', title: 'Clean Code',              author: 'Robert C. Martin',    category: 'Tech',     type: 'book',  publisher: 'Prentice Hall',      year: 2008, copies: 4 },
      { bookId: 'B005', title: 'Sapiens',                 author: 'Yuval Noah Harari',   category: 'History',  type: 'book',  publisher: 'Harper Collins',     year: 2011, copies: 3 },
      { bookId: 'M001', title: 'Inception',               author: 'Christopher Nolan',   category: 'Drama',    type: 'movie', publisher: 'Warner Bros',        year: 2010, copies: 2 },
      { bookId: 'M002', title: 'The Dark Knight',         author: 'Christopher Nolan',   category: 'Action',   type: 'movie', publisher: 'Warner Bros',        year: 2008, copies: 2 },
    ]);
    console.log('✅ Sample books/movies seeded (7 items)');
  }
};

// ── Start server ──
const PORT = process.env.PORT || 5000;

app.listen(PORT, async () => {
  console.log(`\n🚀 Server running on http://localhost:${PORT}`);
  await connectDB();
  await seedData();
});
