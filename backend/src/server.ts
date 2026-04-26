// backend/src/server.ts
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { scoringRouter } from './scoring/router';
import { securityRouter } from './security/router';
import { oracleRouter } from './oracle/router';
import { zkRouter } from './zk/router';
import privatbankRouter from './privatbank/router';
import paybisRouter from './paybis/router';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000' }));
app.use(express.json());

// ─── Health Check ───
app.get('/health', (_req, res) => {
    res.json({
        status: 'ok',
        version: '1.0.0',
        modules: ['scoring', 'security', 'oracle', 'zk'],
        timestamp: new Date().toISOString(),
    });
});

// ─── Routes ───
app.use('/api/scoring', scoringRouter);
app.use('/api/security', securityRouter);
app.use('/api/oracle', oracleRouter);
app.use('/api/zk', zkRouter);
app.use('/api/privatbank', privatbankRouter);
app.use('/api/paybis', paybisRouter);

app.listen(PORT, () => {
    console.log(`🚀 Agro-Exchange Backend running on port ${PORT}`);
    console.log(`   ├── Scoring Engine:  /api/scoring`);
    console.log(`   ├── Security (STRIDE/SIRN): /api/security`);
    console.log(`   ├── Oracle Service:  /api/oracle`);
    console.log(`   ├── ZK Verification: /api/zk`);
    console.log(`   ├── PrivatBank:      /api/privatbank`);
    console.log(`   └── Paybis OnRamp:   /api/paybis`);
});

export default app;
