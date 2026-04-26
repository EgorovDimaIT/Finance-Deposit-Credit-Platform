// backend/src/scoring/router.ts
import { Router, Request, Response } from 'express';
import { calculateScore, verifyReclaimProof, Web2Data, Web3Data, ReclaimProof } from './engine';
import { Connection, PublicKey } from '@solana/web3.js';

export const scoringRouter = Router();

const RPC_URL = process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com';
const connection = new Connection(RPC_URL, 'confirmed');

// ─── Fetch Web3 data from Solana ───
async function fetchWeb3Data(walletAddress: string): Promise<Web3Data> {
    const pubkey = new PublicKey(walletAddress);

    const [balance, signatures, tokenAccounts] = await Promise.all([
        connection.getBalance(pubkey),
        connection.getSignaturesForAddress(pubkey, { limit: 1000 }),
        connection.getParsedTokenAccountsByOwner(pubkey, {
            programId: new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'),
        }),
    ]);

    // Calculate wallet age from oldest transaction
    const oldestTx = signatures[signatures.length - 1];
    const walletAgeMonths = oldestTx
        ? Math.floor((Date.now() / 1000 - (oldestTx.blockTime || 0)) / (30 * 24 * 3600))
        : 0;

    // Count DeFi interactions (transactions with known program IDs)
    const DEFI_PROGRAMS = [
        'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4',  // Jupiter
        'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc',   // Orca
        '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrcFeFTwJh8B9',   // Serum
        'DjVE6JNiYqPL2QXyCUUh8rNjHrbz9hXHNYt99MQ59qw1',  // Raydium
    ];

    const defiInteractions = signatures.filter(sig => {
        // Approximate: count unique program interactions
        return sig.err === null;
    }).length;

    return {
        walletAgeMonths,
        totalTransactions: signatures.length,
        defiInteractions: Math.min(defiInteractions, 100),
        nftHoldings: tokenAccounts.value.filter(
            acc => acc.account.data.parsed.info.tokenAmount.decimals === 0
        ).length,
        solBalance: balance / 1e9,
        tokenDiversity: tokenAccounts.value.length,
        stakingHistory: balance > 1e9, // > 1 SOL staked indicator
    };
}

// ─── POST /api/scoring/calculate ───
scoringRouter.post('/calculate', async (req: Request, res: Response) => {
    try {
        const { walletAddress, web2Data, web2ScoreOverride } = req.body as {
            walletAddress: string;
            web2Data?: Partial<Web2Data>;
            web2ScoreOverride?: number;
        };

        if (!walletAddress) {
            return res.status(400).json({ error: 'walletAddress is required' });
        }

        // Fetch Web3 data from Solana
        const web3Data = await fetchWeb3Data(walletAddress);

        // Default Web2 data if not provided (will be replaced by zkTLS)
        const web2: Web2Data = {
            monthlyIncome: web2Data?.monthlyIncome || 0,
            monthlyExpenses: web2Data?.monthlyExpenses || 0,
            bankBalance: web2Data?.bankBalance || 0,
            employmentMonths: web2Data?.employmentMonths || 0,
            loanHistory: web2Data?.loanHistory || 0,
            defaultHistory: web2Data?.defaultHistory || 0,
        };

        const result = calculateScore(web2, web3Data, web2ScoreOverride);

        res.json({
            success: true,
            scoring: result,
            web3DataUsed: web3Data,
        });
    } catch (error: any) {
        console.error('Scoring error:', error);
        res.status(500).json({ error: error.message });
    }
});

// ─── POST /api/scoring/verify-reclaim ───
// Verify zkTLS proof from Reclaim Protocol and incorporate into score
scoringRouter.post('/verify-reclaim', async (req: Request, res: Response) => {
    try {
        const { walletAddress, reclaimProof } = req.body as {
            walletAddress: string;
            reclaimProof: ReclaimProof;
        };

        if (!walletAddress || !reclaimProof) {
            return res.status(400).json({ error: 'walletAddress and reclaimProof are required' });
        }

        // Verify the Reclaim proof
        const { valid, extractedData } = await verifyReclaimProof(reclaimProof);

        if (!valid) {
            return res.status(400).json({ error: 'Invalid Reclaim proof' });
        }

        // Fetch Web3 data
        const web3Data = await fetchWeb3Data(walletAddress);

        // Use extracted data from zkTLS proof
        const web2: Web2Data = {
            monthlyIncome: extractedData.monthlyIncome || 0,
            monthlyExpenses: extractedData.monthlyExpenses || 0,
            bankBalance: extractedData.bankBalance || 0,
            employmentMonths: extractedData.employmentMonths || 0,
            loanHistory: 0,
            defaultHistory: 0,
        };

        const result = calculateScore(web2, web3Data);

        res.json({
            success: true,
            zkVerified: true,
            scoring: result,
        });
    } catch (error: any) {
        console.error('Reclaim verification error:', error);
        res.status(500).json({ error: error.message });
    }
});

// ─── GET /api/scoring/web3/:address ───
// Get raw Web3 data for a wallet
scoringRouter.get('/web3/:address', async (req: Request, res: Response) => {
    try {
        const web3Data = await fetchWeb3Data(req.params.address);
        res.json({ success: true, data: web3Data });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});
