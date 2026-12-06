import mongoose from 'mongoose';
import { env } from './env.js';

let memoryServer = null;
let supportsTransactions = false;

export async function connectDB(customUri) {
  if (mongoose.connection.readyState === 1) {
    return { uri: mongoose.connection.host, supportsTransactions };
  }

  let uri = customUri || env.mongodbUri;

  if (!uri || env.useInMemoryDb) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri();
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    autoIndex: true,
    serverSelectionTimeoutMS: 10000,
  });

  // Detect replica-set / transaction capability (MongoDB Atlas or RS)
  try {
    const admin = mongoose.connection.db.admin();
    const hello = await admin.command({ hello: 1 });
    supportsTransactions = Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    supportsTransactions = false;
  }

  return { uri, supportsTransactions };
}

export function canUseTransactions() {
  return supportsTransactions;
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
