import { createApp } from './src/app.js';
import { connectDB } from './src/config/db.js';
import { env } from './src/config/env.js';
import { seedDatabase } from './src/seeds/seedData.js';

async function bootstrap() {
  await connectDB();
  await seedDatabase();

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`Sahulat Backend API listening on port ${env.port} (${env.nodeEnv})`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start Sahulat backend server:', err);
  process.exit(1);
});
