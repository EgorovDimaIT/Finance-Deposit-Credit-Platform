// backend/src/oracle/router.ts
// Oracle Service: Multi-source price feeds + logistics delivery confirmation
import { Router, Request, Response } from 'express';
import { Connection, PublicKey, Keypair } from '@solana/web3.js';
import axios from 'axios';

export const oracleRouter = Router();

const RPC_URL = process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com';
const connection = new Connection(RPC_URL, 'confirmed');

// ─── Commodity Price Oracle ───

interface PriceData {
    symbol: string;
    price: number;
    currency: string;
    source: string;
    timestamp: number;
}

const COMMODITY_APIS: Record<string, string> = {
    oBBL: 'https://api.api-ninjas.com/v1/commodityprice?name=crude_oil',
    oLNG: 'https://api.api-ninjas.com/v1/commodityprice?name=natural_gas',
    oWHT: 'https://api.api-ninjas.com/v1/commodityprice?name=wheat',
    oCRN: 'https://api.api-ninjas.com/v1/commodityprice?name=corn',
};

// Pyth Network price feeds on Solana
const PYTH_FEEDS: Record<string, string> = {
    SOL: 'H6ARHf6YXhGYeQfUzQNGk6rDNnLBQKrenN712K4AQJEG',
    BTC: 'GVXRSBjFk6e6J3NbVPXohDJwcHsj4MHdEETsHqJc3dYZ',
    ETH: 'JBu1AL4obBcCMqKBBxhpWCNUt136ijcXjwWUQ2wuFmGP',
};

oracleRouter.get('/prices', async (_req: Request, res: Response) => {
    try {
        const prices: PriceData[] = [];

        // Fetch commodity prices from API Ninjas
        const apiKey = process.env.API_NINJAS_KEY;
        if (apiKey) {
            const requests = Object.entries(COMMODITY_APIS).map(async ([symbol, url]) => {
                try {
                    const response = await axios.get(url, {
                        headers: { 'X-Api-Key': apiKey },
                    });
                    if (response.data) {
                        prices.push({
                            symbol,
                            price: parseFloat(response.data.price || response.data[0]?.price || '0'),
                            currency: 'USD',
                            source: 'api-ninjas',
                            timestamp: Date.now(),
                        });
                    }
                } catch (e) {
                    // Skip failed feeds
                }
            });
            await Promise.allSettled(requests);
        }

        // Fetch Solana token prices from Pyth
        for (const [symbol, feedId] of Object.entries(PYTH_FEEDS)) {
            try {
                const feedPubkey = new PublicKey(feedId);
                const accountInfo = await connection.getAccountInfo(feedPubkey);
                if (accountInfo) {
                    // Parse Pyth price account data
                    const data = accountInfo.data;
                    const priceComponent = data.readBigInt64LE(208);
                    const exponent = data.readInt32LE(20);
                    const price = Number(priceComponent) * Math.pow(10, exponent);

                    prices.push({
                        symbol,
                        price,
                        currency: 'USD',
                        source: 'pyth-network',
                        timestamp: Date.now(),
                    });
                }
            } catch (e) {
                // Skip failed feeds
            }
        }

        res.json({ success: true, prices, count: prices.length });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// ─── Logistics / Delivery Oracle ───

interface DeliveryEvent {
    escrowId: string;
    carrier: string;
    trackingId: string;
    status: 'in_transit' | 'arrived' | 'customs' | 'delivered';
    location: string;
    timestamp: number;
    confirmedBy: string;
}

const deliveryEvents: DeliveryEvent[] = [];

// POST /api/oracle/delivery/confirm
// Called by logistics partners / IoT sensors
oracleRouter.post('/delivery/confirm', async (req: Request, res: Response) => {
    try {
        const { escrowId, carrier, trackingId, status, location, apiKey } = req.body;

        // Verify API key for the logistics partner
        const validKeys = (process.env.LOGISTICS_API_KEYS || '').split(',');
        if (!validKeys.includes(apiKey)) {
            return res.status(401).json({ error: 'Invalid logistics API key' });
        }

        const event: DeliveryEvent = {
            escrowId,
            carrier,
            trackingId,
            status,
            location,
            timestamp: Date.now(),
            confirmedBy: carrier,
        };
        deliveryEvents.push(event);

        // If delivered, trigger on-chain confirmation
        if (status === 'delivered') {
            console.log(`📦 Delivery confirmed for escrow ${escrowId}. Ready for on-chain settlement.`);
            // In production: Oracle keypair signs the on-chain confirm_delivery instruction
        }

        res.json({ success: true, event });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// GET /api/oracle/delivery/:escrowId
oracleRouter.get('/delivery/:escrowId', (req: Request, res: Response) => {
    const events = deliveryEvents.filter(e => e.escrowId === req.params.escrowId);
    res.json({ success: true, events, latest: events[events.length - 1] || null });
});

// ─── Jupiter/Jito Best Route Oracle ───

oracleRouter.post('/route/best', async (req: Request, res: Response) => {
    try {
        const { inputMint, outputMint, amount, slippageBps } = req.body;

        // Query Jupiter for best swap route
        const jupiterRes = await axios.get('https://quote-api.jup.ag/v6/quote', {
            params: {
                inputMint,
                outputMint,
                amount: amount.toString(),
                slippageBps: slippageBps || 50,
                onlyDirectRoutes: false,
            },
        });

        const quote = jupiterRes.data;

        // Check for Jito bundle opportunity (MEV protection)
        let jitoTip = 0;
        if (parseInt(amount) > 1000000) { // > 1 USDC threshold for Jito
            try {
                const jitoRes = await axios.get('https://bundles.jito.wtf/api/v1/bundles/tip_floor');
                jitoTip = jitoRes.data?.[0]?.landed_tips_50th_percentile || 10000; // lamports
            } catch (e) {
                jitoTip = 10000; // default tip
            }
        }

        res.json({
            success: true,
            route: {
                inputMint,
                outputMint,
                inAmount: quote.inAmount,
                outAmount: quote.outAmount,
                priceImpactPct: quote.priceImpactPct,
                routePlan: quote.routePlan,
                jitoProtection: jitoTip > 0,
                jitoTipLamports: jitoTip,
            },
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});
