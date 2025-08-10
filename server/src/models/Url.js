import mongoose from 'mongoose';

const urlSchema = new mongoose.Schema(
  {
    original_url: { type: String, required: true, index: true },
    short_code: { type: String, required: true, unique: true, index: true },
    visits: { type: Number, required: true, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.model('Url', urlSchema);



