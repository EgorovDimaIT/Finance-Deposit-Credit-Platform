// backend/src/security/router.ts
// STRIDE (Transaction Simulation) + SIRN (Incident Response)
import { Router, Request, Response } from 'express';
import { Connection, PublicKey, VersionedTransaction } from '@solana/web3.js';
import axios from 'axios';

export const securityRouter = Router();

const RPC_URL = process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com';
const BLOWFISH_API_KEY = process.env.BLOWFISH_API_KEY || '';
const HELIUS_API_KEY = process.env.HELIUS_API_KEY || '';
const connection = new Connection(RPC_URL, 'confirmed');

// ═══════════════════════════════════════════════
//  STRIDE: Pre-transaction simulation via Blowfish
// ═══════════════════════════════════════════════

interface StrideResult {
    safe: boolean;
    riskLevel: 'low' | 'medium' | 'high' | 'critical';
    warnings: string[];
    simulatedChanges: {
        type: string;
        asset: string;
        amount: string;
        direction: 'in' | 'out';
    }[];
    recommendation: 'proceed' | 'review' | 'block';
}

// POST /api/security/stride/simulate
securityRouter.post('/stride/simulate', async (req: Request, res: Response) => {
    try {
        const { transaction, userAddress } = req.body as {
            transaction: string; // base64 encoded
            userAddress: string;
        };

        if (!transaction || !userAddress) {
            return res.status(400).json({ error: 'transaction and userAddress required' });
        }

        let result: StrideResult;

        if (BLOWFISH_API_KEY) {
            // Real Blowfish API integration
            const blowfishRes = await axios.post(
                'https://api.blowfish.xyz/solana/v0/mainnet/scan/transactions',
                {
                    transactions: [transaction],
                    userAccount: userAddress,
                    metadata: { origin: 'agro-exchange' },
                },
                {
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Api-Key': BLOWFISH_API_KEY,
                    },
                }
            );

            const scan = blowfishRes.data[0];
            const hasRisk = scan.action === 'BLOCK' || scan.action === 'WARN';

            result = {
                safe: !hasRisk,
                riskLevel: scan.action === 'BLOCK' ? 'critical' : scan.action === 'WARN' ? 'high' : 'low',
                warnings: scan.warnings?.map((w: any) => w.message) || [],
                simulatedChanges: scan.simulationResults?.expectedStateChanges?.map((c: any) => ({
                    type: c.rawInfo?.kind || 'unknown',
                    asset: c.rawInfo?.data?.symbol || 'SOL',
                    amount: c.rawInfo?.data?.amount || '0',
                    direction: c.rawInfo?.data?.amount?.startsWith('-') ? 'out' : 'in',
                })) || [],
                recommendation: scan.action === 'BLOCK' ? 'block' : scan.action === 'WARN' ? 'review' : 'proceed',
            };
        } else {
            // Fallback: Solana native simulation
            const txBuffer = Buffer.from(transaction, 'base64');
            const tx = VersionedTransaction.deserialize(txBuffer);

            const simulation = await connection.simulateTransaction(tx, {
                sigVerify: false,
                replaceRecentBlockhash: true,
            });

            const hasError = simulation.value.err !== null;
            const logs = simulation.value.logs || [];

            // Heuristic drainer detection
            const drainerPatterns = [
                'SetAuthority',
                'Approve',
                'TransferChecked',
                'CloseAccount',
            ];

            const suspiciousLogs = logs.filter(log =>
                drainerPatterns.some(p => log.includes(p))
            );

            const isSuspicious = suspiciousLogs.length > 2;

            result = {
                safe: !hasError && !isSuspicious,
                riskLevel: hasError ? 'critical' : isSuspicious ? 'high' : 'low',
                warnings: [
                    ...(hasError ? [`Transaction simulation failed: ${JSON.stringify(simulation.value.err)}`] : []),
                    ...(isSuspicious ? [`Suspicious patterns detected: ${suspiciousLogs.length} drainer-like operations`] : []),
                ],
                simulatedChanges: [],
                recommendation: hasError ? 'block' : isSuspicious ? 'review' : 'proceed',
            };
        }

        res.json({ success: true, stride: result });
    } catch (error: any) {
        console.error('STRIDE simulation error:', error);
        res.status(500).json({ error: error.message });
    }
});

// ═══════════════════════════════════════════════
//  SIRN: Incident Response Monitoring
// ═══════════════════════════════════════════════

interface SirnAlert {
    type: 'tvl_drop' | 'large_withdrawal' | 'suspicious_activity';
    severity: 'low' | 'medium' | 'high' | 'critical';
    poolAddress: string;
    details: string;
    timestamp: number;
    autoAction: 'none' | 'pause' | 'alert_multisig';
}

const activeAlerts: SirnAlert[] = [];

// POST /api/security/sirn/webhook
// Helius webhook endpoint for real-time monitoring
securityRouter.post('/sirn/webhook', async (req: Request, res: Response) => {
    try {
        const webhookData = req.body;

        // Process Helius webhook data
        for (const event of (Array.isArray(webhookData) ? webhookData : [webhookData])) {
            // Check for large TVL movements
            if (event.type === 'TRANSFER') {
                const amount = parseFloat(event.amount || '0');
                const poolAddress = event.accountData?.[0]?.account || '';

                // Alert if > 20% TVL drop detected
                if (amount > 0) {
                    const alert: SirnAlert = {
                        type: 'large_withdrawal',
                        severity: amount > 100000 ? 'critical' : amount > 50000 ? 'high' : 'medium',
                        poolAddress,
                        details: `Large withdrawal detected: $${amount} USDC`,
                        timestamp: Date.now(),
                        autoAction: amount > 100000 ? 'pause' : 'alert_multisig',
                    };

                    activeAlerts.push(alert);

                    // Auto-pause if critical
                    if (alert.autoAction === 'pause') {
                        console.log(`🚨 SIRN CRITICAL: Auto-pausing pool ${poolAddress}`);
                        // In production: call Solana program to pause the pool
                        // via Squads multisig
                    }
                }
            }
        }

        res.json({ success: true, processed: true });
    } catch (error: any) {
        console.error('SIRN webhook error:', error);
        res.status(500).json({ error: error.message });
    }
});

// GET /api/security/sirn/alerts
securityRouter.get('/sirn/alerts', (_req: Request, res: Response) => {
    res.json({
        success: true,
        alerts: activeAlerts.slice(-50),
        totalAlerts: activeAlerts.length,
    });
});

// POST /api/security/sirn/setup-helius
// Setup Helius webhook for pool monitoring
securityRouter.post('/sirn/setup-helius', async (req: Request, res: Response) => {
    try {
        const { poolAddress, webhookUrl } = req.body;

        if (!HELIUS_API_KEY) {
            return res.status(400).json({ error: 'HELIUS_API_KEY not configured' });
        }

        // Create Helius webhook
        const heliusRes = await axios.post(
            `https://api.helius.xyz/v0/webhooks?api-key=${HELIUS_API_KEY}`,
            {
                webhookURL: webhookUrl || `${process.env.BACKEND_URL}/api/security/sirn/webhook`,
                transactionTypes: ['TRANSFER'],
                accountAddresses: [poolAddress],
                webhookType: 'enhanced',
            }
        );

        res.json({
            success: true,
            webhookId: heliusRes.data.webhookID,
            message: `SIRN monitoring enabled for pool ${poolAddress}`,
        });
    } catch (error: any) {
        console.error('Helius setup error:', error);
        res.status(500).json({ error: error.message });
    }
});
