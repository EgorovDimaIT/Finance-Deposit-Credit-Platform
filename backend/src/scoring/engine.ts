// backend/src/scoring/engine.ts
// Hybrid Scoring Engine: Web2 (bank data via zkTLS) + Web3 (on-chain activity)
import crypto from 'crypto';

export interface Web2Data {
    monthlyIncome: number;
    monthlyExpenses: number;
    bankBalance: number;
    employmentMonths: number;
    // Alternative Credit Scoring details
    incomeStabilityScore: number; // 0-100 based on regular large deposits
    salaryRegularity: number;     // 0-100 based on dates of income
    expenseLevelRatio: number;    // Expenses / Income
    loanHistory: number;
    defaultHistory: number;
}

export interface Web3Data {
    walletAgeMonths: number;
    totalTransactions: number;
    defiInteractions: number;
    nftHoldings: number;
    solBalance: number;
    tokenDiversity: number;
    stakingHistory: boolean;
}

export interface ScoringResult {
    score: number;              // Mastercard Alternative style: 0 - 1000
    grade: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
    maxLoanAmount: number;      // in USDC
    interestRateBps: number;    // basis points (e.g. 500 = 5.00%)
    riskCategory: 'prime_plus' | 'prime' | 'near_prime' | 'subprime' | 'unscorable';
    breakdown: {
        openBankingScore: number; // Up to 500
        web3Reputation: number;   // Up to 500
        incomeStability: number;
        expenseControl: number;
    };
    proofHash: string;          // Cryptographic proof (SHA256)
    timestamp: number;
}

// ─── Alternative Scoring Formula (Mastercard Logic) ───

// Calculates Web2 / OpenBanking footprint. Max = 500
function calculateAlternativeWeb2Score(data: Web2Data): number {
    let score = 0;

    // 1. Income Stability & Regularity (max 200 pts)
    // Regular steady salaries are valued highly
    score += (data.salaryRegularity / 100) * 100;
    score += (data.incomeStabilityScore / 100) * 100;

    // 2. Expenditure Control / Utilization Ratio (max 150 pts)
    // Lower ratio = more resilient
    const expRatio = data.expenseLevelRatio > 0 ? data.expenseLevelRatio : 1;
    let expScore = 0;
    if (expRatio < 0.4) expScore = 150;
    else if (expRatio < 0.6) expScore = 120;
    else if (expRatio < 0.8) expScore = 80;
    else if (expRatio < 1.0) expScore = 40;
    score += expScore;

    // 3. Current Liquidity / Bank Balance Reserve (max 150 pts)
    // Based on how many months of expenses they can survive (up to 6)
    const reserveMonths = data.bankBalance / Math.max(data.monthlyExpenses, 1);
    const reserveScore = Math.min(150, (reserveMonths / 6) * 150);
    score += reserveScore;

    return Math.min(500, score);
}

// Calculates On-Chain Crypto footprint. Max = 500
function calculateWeb3Score(data: Web3Data): number {
    let score = 0;

    // Wallet age (max 100 pts) 1 pt per month up to 24 months = roughly scalable
    score += Math.min(100, (data.walletAgeMonths / 24) * 100);

    // Transaction activity (max 100 pts)
    score += Math.min(100, (data.totalTransactions / 500) * 100);

    // DeFi interactions & behavior (max 150 pts)
    score += Math.min(150, (data.defiInteractions / 50) * 150);

    // Capital & Staking (max 150 pts)
    const balanceScore = Math.min(100, (data.solBalance / 50) * 100);
    const stakingBonus = data.stakingHistory ? 50 : 0;
    score += (balanceScore + stakingBonus);

    return Math.min(500, score);
}

export function calculateScore(web2: Web2Data, web3: Web3Data, externalWeb2Score?: number): ScoringResult {
    const obScore = externalWeb2Score !== undefined ? externalWeb2Score : calculateAlternativeWeb2Score(web2);
    const web3Score = calculateWeb3Score(web3);
    const score = Math.round(obScore + web3Score); // Out of 1000

    // Grade calculation similar to institutional bureaus (e.g. FICO or VantageScore ranges mapped)
    let grade: ScoringResult['grade'];
    if (score >= 800) grade = 'A';       // Exceptional
    else if (score >= 740) grade = 'B';  // Very Good
    else if (score >= 670) grade = 'C';  // Good
    else if (score >= 580) grade = 'D';  // Fair
    else if (score >= 300) grade = 'E';  // Poor
    else grade = 'F';

    // Risk Categorization (Mastercard/Industry Standard format)
    let riskCategory: ScoringResult['riskCategory'];
    if (score >= 800) riskCategory = 'prime_plus';
    else if (score >= 720) riskCategory = 'prime';
    else if (score >= 640) riskCategory = 'near_prime';
    else if (score >= 500) riskCategory = 'subprime';
    else riskCategory = 'unscorable';
    // Calculate max loan amount based on score
    const maxLoanAmount = score >= 800
        ? Math.min(web2.monthlyIncome * 12, 500000)
        : score >= 720
            ? Math.min(web2.monthlyIncome * 8, 200000)
            : score >= 640
                ? Math.min(web2.monthlyIncome * 4, 50000)
                : score >= 500
                    ? 5000
                    : 0;

    // Interest rate: lower score = higher rate (BPS: 350 = 3.50%)
    const interestRateBps = score >= 800 ? 350 : score >= 720 ? 500 : score >= 640 ? 850 : score >= 500 ? 1500 : 2500;

    // Create deterministic proof hash
    const inputData = JSON.stringify({ web2, web3 });
    const proofHash = crypto.createHash('sha256').update(inputData).digest('hex');

    return {
        score,
        grade,
        maxLoanAmount,
        interestRateBps,
        riskCategory,
        breakdown: {
            openBankingScore: Math.round(obScore),
            web3Reputation: Math.round(web3Score),
            incomeStability: Math.round(web2.incomeStabilityScore),
            expenseControl: Math.round((1 - web2.expenseLevelRatio) * 100),
        },
        proofHash,
        timestamp: Date.now(),
    };
}

// ─── zkTLS Reclaim Protocol Integration ───

export interface ReclaimProof {
    provider: string;          // e.g. "bank_of_america", "revolut"
    claimType: string;         // e.g. "balance_above", "income_proof"
    claimValue: string;        // Encrypted threshold
    signature: string;         // Reclaim attestation signature
    timestamp: number;
    epoch: number;
}

export async function verifyReclaimProof(proof: ReclaimProof): Promise<{
    valid: boolean;
    extractedData: Partial<Web2Data>;
}> {
    // Reclaim Protocol verification
    // In production: call Reclaim SDK to verify attestation
    const RECLAIM_API = process.env.RECLAIM_API_URL || 'https://api.reclaimprotocol.org';

    try {
        const response = await fetch(`${RECLAIM_API}/v1/verify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                proof: proof.signature,
                provider: proof.provider,
                epoch: proof.epoch,
            }),
        });

        if (!response.ok) {
            return { valid: false, extractedData: {} };
        }

        const result = await response.json() as any;

        // Extract financial data from verified claim
        const extractedData: Partial<Web2Data> = {
            monthlyIncome: 0,
            monthlyExpenses: 0,
            bankBalance: 0,
            employmentMonths: 0,
            incomeStabilityScore: 50,
            salaryRegularity: 50,
            expenseLevelRatio: 1,
            loanHistory: 0,
            defaultHistory: 0
        };

        switch (proof.claimType) {
            case 'balance_above':
                extractedData.bankBalance = parseFloat(proof.claimValue);
                break;
            case 'income_proof':
                extractedData.monthlyIncome = parseFloat(proof.claimValue);
                break;
            case 'employment_status':
                extractedData.employmentMonths = parseInt(proof.claimValue);
                break;
        }

        return { valid: result.verified === true, extractedData };
    } catch (error) {
        console.error('Reclaim verification failed:', error);
        return { valid: false, extractedData: {} };
    }
}
