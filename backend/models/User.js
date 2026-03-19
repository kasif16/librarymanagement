const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  userId:           { type: String, required: true, unique: true, trim: true },
  name:             { type: String, required: true, trim: true },
  email:            { type: String, required: true, unique: true, lowercase: true, trim: true },
  password:         { type: String, required: true },
  role:             { type: String, enum: ['admin', 'student'], default: 'student' },
  phone:            { type: String, trim: true },
  address:          { type: String, trim: true },
  membershipStatus: { type: String, enum: ['Active', 'Expired', 'Cancelled'], default: 'Active' },
  membershipStart:  { type: Date, default: Date.now },
  membershipEnd:    { type: Date },
}, { timestamps: true });

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
