import { connectDB, disconnectDB } from '../config/db.js';
import { seedDatabase } from './seedData.js';

async function run() {
  await connectDB();
  const result = await seedDatabase();
  console.log(result.message);
  await disconnectDB();
}

run().catch((err) => {
  console.error('Seed error:', err);
  process.exit(1);
});
