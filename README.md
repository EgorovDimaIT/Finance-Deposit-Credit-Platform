# 🏦 OMNI Neobank: Hybrid Finance & Credit Platform

OMNI is a next-generation decentralized financial platform (dApp) built on **Solana** and **Next.js**, bridging the gap between traditional banking (Web2) and decentralized finance (Web3). It offers an end-to-end ecosystem where users can obtain loans, earn transparent yield, and seamlessly move between fiat (PrivatBank/UAH/USD) and crypto (USDC/SOL) using state-of-the-art alternative scoring models.

## 🌟 Core Architecture & Features

### 1. Hybrid Credit Scoring Engine (Web2 + Web3)
Instead of relying strictly on traditional credit bureaus or 100% over-collateralization, OMNI uses an intelligent **Decision Engine**:
- **Scenario A (Score > 750):** Connects to traditional OpenBanking (PrivatBank API) to verify stable income, low expense ratios, and liquid buffers. If passed, the Smart Contract immediately issues an **unsecured loan** (Direct to Wallet).
- **Scenario B (Score < 750):** If traditional metrics are weak, the system automatically pivots to asking for a mathematically safe **70% LTV** collateral package (Crypto or RWA-backed tokens).

### 2. P2P Investment Marketplace (Deposits)
Transparently compares traditional fiat deposits vs DeFi yields vs OMNI Fund:
- PrivatBank Fiat Deposit: ~0.9% / month
- Solana Kamino DeFi: ~0.75% / month
- **OMNI Neobank Fund (P2P):** ~1.5% / month (Subsidized by algorithmic scoring and LTV mechanics). 

### 3. Frictionless Fiat-to-Crypto (Auth-Key OnRamp)
Integrated with **Paybis B2B SDK** to provide seamless Web3 onboarding. Users do not need emails, passwords, or OTPs. OMNI hashes the user's Solana wallet address dynamically to spin up a secure, invisible `partnerUserId`, enabling auto-login 1-click purchases of SOL, BTC, or USDC with any credit card.

### 4. Enterprise-Grade Security
- **🛡️ STRIDE (Transaction Guard):** Every transaction payload passes through Blowfish API heuristics before being signed, actively blocking drainer attacks and honeypots.
- **🚨 SIRN (Incident Response):** Real-time TVL monitoring using Helius Webhooks. If >20% volume mysteriously leaves a pool in <1 minute, the master contract auto-freezes to prevent flash-loan exploits.
- **ZK Privacy:** Uses Zero-Knowledge proofs to verify income levels without reading unencrypted raw payloads.

## 🛠 Tech Stack

- **Frontend:** Next.js (App Router), React, TailwindCSS, WalletConnect, Web3.js
- **Backend:** Node.js, Express, Axios, Typescript.
- **Blockchain:** Solana (Anchor Framework), SPL Tokens.
- **External Integrations:** Paybis API (Fiat OnRamp), PrivatBank OpenBanking, Blowfish (STRIDE), Helius (SIRN).

## 🚀 Local Development

### 1. Install Dependencies
```bash
# In the frontend directory:
npm install --force
npm run dev

# In the backend directory:
npm install
npm run dev
```

### 2. Deploy On-Chain Smart Contracts
Set your CLI configuration to devnet, airdrop SOL, and run:
```bash
cd on-chain/exchange
anchor build
anchor deploy --provider.cluster devnet
```

### 3. Environment Variables (.env)
You will need API keys for the production environment:
- `PAYBIS_API_KEY` & `PAYBIS_API_SECRET`
- `HELIUS_API_KEY`
- `BLOWFISH_API_KEY`

---
*Built during the 2026 Liquify / Solana Hackathon.*
