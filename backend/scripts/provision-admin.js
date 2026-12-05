import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const { MONGO_URI, ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME = 'ExamTracker Administrator' } = process.env;
if (!MONGO_URI || !ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12 || ADMIN_PASSWORD.length > 200) {
  console.error('Set MONGO_URI, ADMIN_EMAIL and ADMIN_PASSWORD (12–200 characters).');
  process.exit(1);
}
const schema = new mongoose.Schema({
  name: String, email: { type:String, unique:true, lowercase:true, trim:true, required:true }, hash:String,
  role:{type:String,enum:['USER','ADMIN'],default:'USER'},status:{type:String,enum:['ACTIVE','SUSPENDED'],default:'ACTIVE'},
  lastLoginAt:Date
},{timestamps:true});
const User=mongoose.model('User',schema);
try {
  await mongoose.connect(MONGO_URI);
  const email=ADMIN_EMAIL.toLowerCase().trim();
  const hash=await bcrypt.hash(ADMIN_PASSWORD,12);
  const user=await User.findOneAndUpdate({email},{$set:{name:String(ADMIN_NAME).slice(0,80),role:'ADMIN',status:'ACTIVE'},$setOnInsert:{email,hash}}, {new:true,upsert:true,setDefaultsOnInsert:true});
  if (user.hash !== hash && process.env.ADMIN_RESET_PASSWORD === 'true') { user.hash=hash; await user.save(); }
  console.log(`Administrator provisioned: ${user.email} (${user._id}).`);
  console.log('Existing password was retained unless ADMIN_RESET_PASSWORD=true was explicitly set.');
} catch (error) {
  console.error('Administrator provisioning failed:',error.message); process.exitCode=1;
} finally { await mongoose.disconnect(); }
