import 'dotenv/config';
import mongoose from 'mongoose';
const uri=process.env.MONGO_URI;
if(!uri){console.error('Set MONGO_URI in backend/.env');process.exit(1);}
try{
  await mongoose.connect(uri);
  const users=mongoose.connection.collection('users');
  const [roles,statuses,lastLogin]=await Promise.all([
    users.updateMany({$or:[{role:{$exists:false}},{role:null}]},{$set:{role:'USER'}}),
    users.updateMany({$or:[{status:{$exists:false}},{status:null}]},{$set:{status:'ACTIVE'}}),
    users.updateMany({lastLoginAt:{$exists:false}},{$set:{lastLoginAt:null}})
  ]);
  console.log(`Admin-field migration complete. role: ${roles.modifiedCount}, status: ${statuses.modifiedCount}, lastLoginAt: ${lastLogin.modifiedCount} users updated.`);
}catch(e){console.error('Migration failed:',e.message);process.exitCode=1;}finally{await mongoose.disconnect();}
