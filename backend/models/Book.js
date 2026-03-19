const mongoose = require('mongoose');

const bookSchema = new mongoose.Schema({
  bookId:    { type: String, required: true, unique: true, trim: true },
  title:     { type: String, required: true, trim: true },
  author:    { type: String, required: true, trim: true },
  category:  { type: String, required: true, trim: true },
  type:      { type: String, enum: ['book', 'movie'], default: 'book' },
  publisher: { type: String, trim: true },
  year:      { type: Number },
  copies:    { type: Number, default: 1 },
  status:    { type: String, enum: ['available', 'issued'], default: 'available' },
}, { timestamps: true });

module.exports = mongoose.model('Book', bookSchema);
