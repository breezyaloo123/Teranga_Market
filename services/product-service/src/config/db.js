const mongoose = require('mongoose');

const connectDB = async () => {
  const conn = await mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 3000,
  });
  console.log(`MongoDB connecté avec succès : ${conn.connection.host}`);
  return conn;
};

module.exports = connectDB;
