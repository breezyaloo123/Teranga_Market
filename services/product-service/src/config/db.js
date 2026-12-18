const mongoose = require('mongoose');

let connectingPromise = null;
let reconnectTimer = null;

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (connectingPromise) return connectingPromise;

  connectingPromise = mongoose
    .connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 3000,
    })
    .then((conn) => {
      console.log(`MongoDB connecté avec succès : ${conn.connection.host}`);
      return conn;
    })
    .finally(() => {
      connectingPromise = null;
    });

  return connectingPromise;
};

const startMongoReconnectLoop = (onReconnect) => {
  if (reconnectTimer) return;
  reconnectTimer = setInterval(async () => {
    if (mongoose.connection.readyState !== 0) return;
    try {
      await connectDB();
      if (typeof onReconnect === 'function') {
        await onReconnect();
      }
    } catch {
      // MongoDB toujours indisponible : nouvelle tentative au cycle suivant
    }
  }, 5000);
  reconnectTimer.unref?.();
};

module.exports = connectDB;
module.exports.startMongoReconnectLoop = startMongoReconnectLoop;
