import 'dotenv/config';
import express from 'express';
import { buildApiRouter } from './api.ts';

const app = express();
const PORT = Number(process.env.PORT || 5000);

app.get('/', (_req, res) => {
  res.json({ ok: true, service: 'sahulat-backend', docs: '/api/health' });
});

app.use('/api', buildApiRouter());

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Sahulat backend running on http://0.0.0.0:${PORT}`);
});
