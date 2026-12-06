import express from 'express';
import { buildApiRouter } from '../src/api.ts';

const app = express();

app.get('/', (_req, res) => {
  res.json({ ok: true, service: 'sahulat-backend', docs: '/api/health' });
});

app.use('/api', buildApiRouter());
app.use('/', buildApiRouter());

export default app;
