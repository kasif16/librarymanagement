const mongoose = require('mongoose');

const issuedBookSchema = new mongoose.Schema({
  book:             { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  student:          { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  issuedOn:         { type: Date, default: Date.now },
  dueDate:          { type: Date, required: true },
  status:           { type: String, enum: ['issued', 'returned', 'overdue'], default: 'issued' },
  returnedOn:       { type: Date },
  actualReturnDate: { type: Date },
  finePerDay:       { type: Number, default: 2 },
  fineAmount:       { type: Number, default: 0 },
  finePaid:         { type: Boolean, default: false },
  remarks:          { type: String, trim: true },
}, { timestamps: true });

issuedBookSchema.pre(/^find/, function (next) {
  this.populate('book',    'title author category bookId type publisher year')
      .populate('student', 'name userId email phone membershipStatus');
  next();
});

module.exports = mongoose.model('IssuedBook', issuedBookSchema);
