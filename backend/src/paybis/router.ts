import { Router } from 'express';
import crypto from 'crypto';

const router = Router();

// Your Paybis keys (in production, they should be in .env)
const PAYBIS_API_URL = 'https://api.paybis.com/v2/request';
const PAYBIS_API_KEY = process.env.PAYBIS_API_KEY || 'sandbox_api_key';
const PAYBIS_API_SECRET = process.env.PAYBIS_API_SECRET || 'sandbox_api_secret_hash_key_12345';

router.post('/init-session', async (req, res) => {
    try {
        const { amount, cryptoCurrency, fiatCurrency, userWalletAddress, destinationAddress } = req.body;

        if (!userWalletAddress) {
            return res.status(400).json({ error: 'wallet address required for Auth Key mapping' });
        }

        // DYNAMIC AUTH KEY: We hash the user's Solana Wallet Address to use as their permanent unique PartnerUserId.
        // This makes sure the user is securely and seamlessly logged in via Auth-Key every time they use their Wallet.
        const partnerUserId = crypto.createHash('sha256').update(userWalletAddress).digest('hex');

        // 2. Form Payload for Paybis
        const payload: any = {
            partnerUserId: partnerUserId,
            passwordless: true, // Auth-key Login Required flag
            amount: parseFloat(amount),
            currencyCodeFrom: fiatCurrency,
            currencyCodeTo: cryptoCurrency,
        };

        // Only inject address into widget if the selected token works on Solana network, 
        // to prevent Paybis format validation error for external blockchains (like Bitcoin, Ethereum, etc)
        if (destinationAddress) {
            payload.cryptoAddress = destinationAddress;
        }

        const payloadString = JSON.stringify(payload);

        // 3. Create HMAC SHA-256 Signature (Paybis Server-to-Server Requirement)
        const signature = crypto
            .createHmac('sha256', PAYBIS_API_SECRET)
            .update(payloadString)
            .digest('hex');

        // 4. Send request to Paybis
        const paybisResponse = await fetch(PAYBIS_API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${PAYBIS_API_KEY}`,
                'X-Signature': signature,
            },
            body: payloadString,
        });

        const data = await paybisResponse.json();

        if (!paybisResponse.ok) {
            console.error("Paybis API Error:", data);
            // Paybis might return errors, so we pass them to frontend gracefully
            return res.status(400).json({ success: false, error: data.message || 'API rejected session' });
        }

        // 5. Return the Session keys (requestId & oneTimeToken)
        res.json({
            success: true,
            requestId: data.requestId,
            oneTimeToken: data.oneTimeToken || null // null on first visit, populated on subsequent returns
        });

    } catch (error: any) {
        console.error('Paybis Internal Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Example Webhook receiver to verify transactions falling into the Escrow / Wallet
router.post('/webhook', async (req, res) => {
    // Process Paybis transaction statuses (e.g. 'COMPLETED')
    const { status, cryptoAddress, amount } = req.body;
    if (status === 'COMPLETED') {
        console.log(`Paybis Escrow Notification: Successfully bought ${amount} crypto for wallet ${cryptoAddress}`);
        // Here you would trigger the Anchor program to log escrow state or unlock P2P
    }
    res.json({ received: true });
});

export default router;
