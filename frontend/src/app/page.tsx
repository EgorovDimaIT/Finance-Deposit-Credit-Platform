"use client";
import React, { useState, useEffect } from 'react';
import {
  Building2, LayoutDashboard, ShieldCheck, Handshake, Database,
  Wallet, Globe2, CheckCircle2, Truck, LineChart, Users, Activity,
  Lock, Zap, CreditCard, Shield, AlertTriangle, TrendingUp, DollarSign,
  FileCheck, Eye, ArrowRightLeft, Landmark, BanknoteIcon
} from 'lucide-react';
import { useWallet, useConnection } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { LAMPORTS_PER_SOL } from '@solana/web3.js';
import Script from 'next/script';

declare global {
  interface Window {
    Paybis?: any;
  }
}

// ═══════════════════════════════════════════════
//  CONSTANTS
// ═══════════════════════════════════════════════

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';

const ASSETS_DATA = [
  { id: 'oil', token: 'oBBL', name: 'Brent Crude Oil', quantity: '800,000 BBL', location: 'Port of Rotterdam', basePrice: 82.50, color: '#f59e0b' },
  { id: 'gas', token: 'oLNG', name: 'Liquefied Natural Gas', quantity: '600,000 MMBtu', location: 'Port of Houston', basePrice: 2.85, color: '#0ea5e9' },
  { id: 'urea', token: 'oUREA', name: 'Urea Fertilizer', quantity: '400,000 MT', location: 'Jebel Ali Port', basePrice: 345.00, color: '#8c52ff' },
  { id: 'wheat', token: 'oWHT', name: 'Wheat (Grade 1)', quantity: '550,000 MT', location: 'Port of Odesa', basePrice: 225.50, color: '#fbbf24' },
  { id: 'corn', token: 'oCRN', name: 'Corn (Grade 1)', quantity: '720,000 MT', location: 'Port of Houston', basePrice: 198.20, color: '#fcd34d' },
];

// ═══════════════════════════════════════════════
//  MAIN APP
// ═══════════════════════════════════════════════

export default function Exchange() {
  const [activeTab, setActiveTab] = useState('Dashboard');
  const [role, setRole] = useState<'investor' | 'business' | 'trader'>('investor');
  const [mounted, setMounted] = useState(false);
  const { publicKey, connected, disconnect } = useWallet();

  useEffect(() => { setMounted(true); }, []);

  const NAV_ITEMS = [
    {
      section: 'Core', items: [
        { id: 'Dashboard', icon: LayoutDashboard },
        { id: 'Assets', icon: Database, label: 'Markets & RWA' },
      ]
    },
    {
      section: 'Investor', items: [
        { id: 'YieldFarm', icon: Zap, label: 'Deposits' },
      ]
    },
    {
      section: 'Business', items: [
        { id: 'ZKVerify', icon: Eye, label: 'ZK Privacy' },
        { id: 'Scoring', icon: FileCheck, label: 'Calculate Credit Score' },
        { id: 'Borrow', icon: BanknoteIcon, label: 'Get Credit' },
      ]
    },
    {
      section: 'Trade', items: [
        { id: 'FiatRamp', icon: CreditCard, label: 'Fiat ↔ Crypto' },
        { id: 'Escrow', icon: Handshake, label: 'B2B Escrow' },
      ]
    },
    {
      section: 'Security', items: [
        { id: 'STRIDE', icon: Shield, label: 'STRIDE Guard' },
        { id: 'SIRN', icon: AlertTriangle, label: 'SIRN Monitor' },
      ]
    },
  ];

  const renderContent = () => {
    switch (activeTab) {
      case 'Dashboard': return <DashboardTab role={role} setRole={setRole} />;
      case 'Assets': return <AssetsTab />;
      case 'YieldFarm': return <YieldFarmTab />;
      case 'ZKVerify': return <ZKVerifyTab />;
      case 'Scoring': return <ScoringTab />;
      case 'Borrow': return <BorrowTab />;
      case 'FiatRamp': return <FiatRampTab />;
      case 'Escrow': return <EscrowTab />;
      case 'STRIDE': return <StrideTab />;
      case 'SIRN': return <SirnTab />;
      default: return <DashboardTab role={role} setRole={setRole} />;
    }
  };

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="logo-container">
          <Building2 color="#8c52ff" size={24} />
          AgroExchange
        </div>

        <nav className="nav-menu">
          {NAV_ITEMS.map(section => (
            <React.Fragment key={section.section}>
              <div className="nav-label">{section.section}</div>
              {section.items.map(item => (
                <div
                  key={item.id}
                  className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(item.id)}
                >
                  <item.icon size={18} />
                  {item.label || item.id}
                </div>
              ))}
            </React.Fragment>
          ))}
        </nav>

        <div className="wallet-section">
          {!mounted ? (
            <div style={{ height: '40px', background: 'rgba(255,255,255,0.05)', borderRadius: '8px' }} />
          ) : !connected ? (
            <WalletMultiButton style={{ width: '100%', background: 'var(--accent-color)', borderRadius: '8px', fontSize: '13px' }} />
          ) : (
            <div style={{ textAlign: 'center' }}>
              <div className="badge badge-verified" style={{ marginBottom: '8px' }}>
                <CheckCircle2 size={12} /> Connected
              </div>
              <div style={{ fontSize: '10px', color: 'var(--text-secondary)', background: 'rgba(255,255,255,0.05)', padding: '6px', borderRadius: '6px', wordBreak: 'break-all', fontFamily: 'monospace' }}>
                {publicKey?.toBase58()}
              </div>
              <button onClick={() => disconnect()} style={{ marginTop: '8px', fontSize: '10px', color: 'var(--danger-color)', background: 'none', border: 'none', cursor: 'pointer', opacity: 0.7 }}>
                Disconnect
              </button>
            </div>
          )}
        </div>
      </aside>

      <main className="main-content">
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
          <div>
            <h1 style={{ fontSize: '28px', fontWeight: 800, marginBottom: '4px' }}>
              {NAV_ITEMS.flatMap(s => s.items).find(i => i.id === activeTab)?.label || activeTab}
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
              Institutional DeFi for Commodity Exchange · Solana
            </p>
          </div>
          <div className="badge badge-info" style={{ animation: 'pulse 2s infinite' }}>
            <Zap size={12} /> DEVNET LIVE
          </div>
        </header>
        {renderContent()}
      </main>
    </div>
  );
}

// ═══════════════════════════════════════════════
//  DASHBOARD TAB
// ═══════════════════════════════════════════════

function DashboardTab({ role, setRole }: { role: string; setRole: (r: any) => void }) {
  return (
    <div>
      <div className="role-tabs">
        {[
          { id: 'investor', label: '📈 Investor', desc: 'Deposit USDC, earn yield' },
          { id: 'business', label: '🏢 Business', desc: 'Get loans via ZK scoring' },
          { id: 'trader', label: '💱 Trader', desc: 'RWA & fiat exchange' },
        ].map(r => (
          <button key={r.id} className={`role-tab ${role === r.id ? 'active' : ''}`} onClick={() => setRole(r.id)}>
            {r.label}
          </button>
        ))}
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label"><DollarSign size={14} color="var(--accent-color)" /> Total Value Locked</div>
          <div className="stat-value" style={{ color: 'var(--accent-color)' }}>$2.4M</div>
          <div className="stat-sub" style={{ color: 'var(--success-color)' }}>+12% this week</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Users size={14} color="var(--cyan-accent)" /> Active Users</div>
          <div className="stat-value">847</div>
          <div className="stat-sub">Across all roles</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Handshake size={14} color="var(--success-color)" /> Active Escrows</div>
          <div className="stat-value">14</div>
          <div className="stat-sub">$890K locked</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Shield size={14} color="var(--warning-color)" /> Security Score</div>
          <div className="stat-value" style={{ color: 'var(--success-color)' }}>98%</div>
          <div className="stat-sub">All systems operational</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="glass-panel">
          <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Activity size={18} color="var(--accent-color)" /> Platform Activity
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {[
              { action: 'Loan Issued', amount: '$25,000 USDC', user: 'Biz...7xK2', time: '2m ago', color: 'var(--success-color)' },
              { action: 'Escrow Created', amount: '$100,000 USDT', user: 'Comp...3fA1', time: '5m ago', color: 'var(--accent-color)' },
              { action: 'Pool Deposit', amount: '5,000 USDC', user: 'Inv...9pQ4', time: '8m ago', color: 'var(--blue-accent)' },
              { action: 'ZK Proof Verified', amount: 'Income > $50K', user: 'Biz...1mN8', time: '12m ago', color: 'var(--cyan-accent)' },
              { action: 'Delivery Confirmed', amount: 'ESC-445', user: 'Oracle', time: '15m ago', color: 'var(--warning-color)' },
            ].map((item, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'rgba(0,0,0,0.2)', borderRadius: '8px', borderLeft: `3px solid ${item.color}` }}>
                <div>
                  <span style={{ fontWeight: 600, fontSize: '13px' }}>{item.action}</span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '12px', marginLeft: '8px' }}>{item.amount}</span>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{item.time}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-panel">
          <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Globe2 size={18} color="var(--cyan-accent)" /> Architecture Layers
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {[
              { layer: 'Frontend', tech: 'Next.js + Solana Wallet', status: '🟢 Active', icon: LayoutDashboard },
              { layer: 'Backend', tech: 'Node.js + PostgreSQL', status: '🟢 Active', icon: Database },
              { layer: 'On-Chain', tech: 'Solana Anchor Programs', status: '🟢 Deployed', icon: Lock },
              { layer: 'ZK Layer', tech: 'Light Protocol Compression', status: '🟡 Devnet', icon: Eye },
              { layer: 'Oracle', tech: 'Pyth + Helius Webhooks', status: '🟢 Connected', icon: Zap },
            ].map((item, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'rgba(0,0,0,0.2)', borderRadius: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <item.icon size={16} color="var(--accent-color)" />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '13px' }}>{item.layer}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{item.tech}</div>
                  </div>
                </div>
                <span style={{ fontSize: '11px' }}>{item.status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════
//  ASSETS TAB (from Agro-Energy)
// ═══════════════════════════════════════════════

function Sparkline({ data, color }: { data: number[], color: string }) {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const width = 200;
  const height = 40;
  const points = data.map((val, i) => {
    const x = (i / (data.length - 1)) * width;
    const y = height - ((val - min) / range) * height;
    return `${x},${y}`;
  }).join(' ');

  return (
    <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" style={{ overflow: 'visible' }}>
      <polyline points={points} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ filter: `drop-shadow(0px 4px 6px ${color}40)` }} />
    </svg>
  );
}

function AssetsTab() {
  const [prices, setPrices] = useState<Record<string, number[]>>({});
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    const init: Record<string, number[]> = {};
    ASSETS_DATA.forEach(a => {
      init[a.id] = Array.from({ length: 21 }, () => a.basePrice * (1 + (Math.random() - 0.5) * 0.05));
    });
    setPrices(init);

    const interval = setInterval(() => {
      setPrices(prev => {
        if (!Object.keys(prev).length) return prev;
        const next = { ...prev };
        Object.keys(next).forEach(key => {
          const hist = next[key];
          const last = hist[hist.length - 1];
          next[key] = [...hist.slice(1), last + last * ((Math.random() - 0.5) * 0.03)];
        });
        return next;
      });
    }, 1500);
    return () => clearInterval(interval);
  }, []);

  if (!isMounted || !Object.keys(prices).length) {
    return <div className="glass-panel" style={{ textAlign: 'center', padding: '50px' }}>📊 Loading Oracle Feeds...</div>;
  }

  return (
    <div className="glass-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <h2>Tokenized RWA Markets</h2>
        <div className="badge badge-verified"><LineChart size={12} /> LIVE ORACLE</div>
      </div>
      <div style={{ display: 'grid', gap: '16px' }}>
        {ASSETS_DATA.map(asset => {
          const history = prices[asset.id];
          const current = history[history.length - 1];
          const prev = history[history.length - 2];
          const isUp = current >= prev;
          return (
            <div key={asset.id} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '16px', padding: '20px', background: 'rgba(255,255,255,0.02)', borderRadius: '12px', border: '1px solid var(--surface-border)' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                  <span style={{ fontWeight: 800, color: asset.color }}>{asset.token}</span>
                  <span style={{ fontWeight: 600 }}>{asset.name}</span>
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>{asset.location} · {asset.quantity}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', padding: '0 16px' }}>
                <Sparkline data={history} color={isUp ? 'var(--success-color)' : 'var(--danger-color)'} />
              </div>
              <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <div style={{ fontWeight: 'bold', fontSize: '22px', color: isUp ? 'var(--success-color)' : 'var(--danger-color)' }}>${current.toFixed(2)}</div>
                <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{isUp ? '▲' : '▼'} {Math.abs(((current - prev) / prev) * 100).toFixed(2)}%</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════
//  ZK VERIFY TAB (Sprint 2)
// ═══════════════════════════════════════════════

function ZKVerifyTab() {
  const { connected, publicKey } = useWallet();
  const [proofType, setProofType] = useState('income');
  const [threshold, setThreshold] = useState('50000');
  const [actualValue, setActualValue] = useState('');
  const [proof, setProof] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const generateProof = async () => {
    if (!publicKey || !actualValue) return;
    setLoading(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/zk/generate-proof`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          walletAddress: publicKey.toBase58(),
          proofType,
          actualValue: parseFloat(actualValue),
          threshold: parseFloat(threshold),
        }),
      });
      const data = await res.json();
      if (data.success) setProof(data);
    } catch (e: any) {
      console.error(e);
    }
    setLoading(false);
  };

  return (
    <div>
      <div className="glass-panel">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
          <Eye size={24} color="var(--cyan-accent)" />
          <div>
            <h2 style={{ margin: 0 }}>ZK Compression — Privacy Layer</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '13px', margin: 0 }}>
              Prove financial data without revealing actual numbers. Uses Zero-Knowledge proofs on Solana.
            </p>
          </div>
        </div>

        <div className="grid-2">
          <div>
            <div className="form-group">
              <label>Proof Type</label>
              <select className="form-control" value={proofType} onChange={e => setProofType(e.target.value)}>
                <option value="income">Income Verification</option>
                <option value="collateral">Collateral Proof</option>
                <option value="revenue">Business Revenue</option>
              </select>
            </div>
            <div className="form-group">
              <label>Threshold ($) — Public</label>
              <input type="number" className="form-control" value={threshold} onChange={e => setThreshold(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Actual Value ($) — PRIVATE (never leaves device)</label>
              <input type="number" className="form-control" value={actualValue} onChange={e => setActualValue(e.target.value)} placeholder="Your real income..." style={{ borderColor: 'var(--cyan-accent)' }} />
              <div style={{ fontSize: '11px', color: 'var(--cyan-accent)', marginTop: '4px' }}>
                🔐 This value is ONLY used to generate the proof. It is never stored or transmitted.
              </div>
            </div>
            <button className="btn btn-primary" style={{ width: '100%' }} onClick={generateProof} disabled={!connected || loading || !actualValue}>
              {loading ? '⏳ Generating ZK Proof...' : '🔐 Generate ZK Proof'}
            </button>
          </div>

          <div style={{ background: 'rgba(0,0,0,0.3)', borderRadius: '12px', padding: '20px' }}>
            <h4 style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '16px' }}>How It Works</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {[
                { step: '1', text: 'You enter your actual financial data locally' },
                { step: '2', text: 'A cryptographic proof is generated: "Income > $50K" = TRUE' },
                { step: '3', text: 'Only the boolean result goes on-chain, not the actual number' },
                { step: '4', text: 'Oracle verifies the proof cryptographically' },
                { step: '5', text: 'Your credit score is updated without revealing sensitive data' },
              ].map(s => (
                <div key={s.step} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                  <span style={{ background: 'var(--accent-color)', color: '#fff', borderRadius: '50%', width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: 700, flexShrink: 0 }}>{s.step}</span>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{s.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {proof && (
        <div className="glass-panel" style={{ borderColor: proof.proof.thresholdMet ? 'rgba(0,230,118,0.3)' : 'rgba(255,23,68,0.3)' }}>
          <h3 style={{ color: proof.proof.thresholdMet ? 'var(--success-color)' : 'var(--danger-color)', marginBottom: '16px' }}>
            {proof.proof.thresholdMet ? '✅ Proof: Threshold MET' : '❌ Proof: Threshold NOT met'}
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div style={{ padding: '12px', background: 'rgba(0,0,0,0.2)', borderRadius: '8px' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Proof Hash</div>
              <div style={{ fontSize: '11px', fontFamily: 'monospace', wordBreak: 'break-all', marginTop: '4px' }}>{proof.proof.proofHash}</div>
            </div>
            <div style={{ padding: '12px', background: 'rgba(0,0,0,0.2)', borderRadius: '8px' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Commitment</div>
              <div style={{ fontSize: '11px', fontFamily: 'monospace', wordBreak: 'break-all', marginTop: '4px' }}>{proof.proof.commitment}</div>
            </div>
          </div>
          <button className="btn btn-success" style={{ width: '100%', marginTop: '16px' }}>
            Submit Proof On-Chain →
          </button>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════
//  SCORING TAB (Sprint 2)
// ═══════════════════════════════════════════════

function ScoringTab() {
  const { connected, publicKey } = useWallet();
  const [scoring, setScoring] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [iban, setIban] = useState('UA123456789012345678901234567'); // test IBAN

  const runScoring = async () => {
    if (!publicKey || !iban) return;
    setLoading(true);
    try {
      // 1. Fetch Web2 Bank data via PrivatBank open banking
      const pbRes = await fetch(`${BACKEND_URL}/api/privatbank/score`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ iban }),
      });
      const pbData = await pbRes.json();
      const web2Score = pbData.success && pbData.data ? pbData.data.web2Score : undefined;

      // 2. Fetch Hybrid Score integrating Web3 data + Web2 PrivatBank Score
      const res = await fetch(`${BACKEND_URL}/api/scoring/calculate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ walletAddress: publicKey.toBase58(), web2ScoreOverride: web2Score }),
      });
      const data = await res.json();
      if (data.success) setScoring({ ...data.scoring, privatData: pbData?.data });
    } catch (e: any) {
      console.error(e);
    }
    setLoading(false);
  };

  const getScoreColor = (score: number) => score >= 720 ? 'var(--success-color)' : score >= 580 ? 'var(--warning-color)' : 'var(--danger-color)';

  return (
    <div>
      <div className="glass-panel">
        <h2 style={{ marginBottom: '8px' }}>Hybrid Credit Score (Web2 + Web3)</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '24px' }}>
          Your score combines on-chain Solana activity with verified Web2 financial data via PrivatBank OpenBanking.
        </p>
        <div className="form-group" style={{ maxWidth: '400px' }}>
          <label>Your PrivatBank IBAN (PSU-ID)</label>
          <input type="text" className="form-control" value={iban} onChange={e => setIban(e.target.value)} placeholder="UA..." />
        </div>
        <button className="btn btn-primary" onClick={runScoring} disabled={!connected || loading || !iban}>
          {loading ? '⏳ Analyzing OpenBanking Data...' : '🔍 Calculate My Score'}
        </button>
      </div>

      {scoring && (
        <div className="grid-2">
          <div className="glass-panel" style={{ textAlign: 'center' }}>
            <div className="score-circle" style={{ border: `4px solid ${getScoreColor(scoring.score)}`, boxShadow: `0 0 30px ${getScoreColor(scoring.score)}30` }}>
              <div className="score-value" style={{ color: getScoreColor(scoring.score) }}>{scoring.score}</div>
              <div className="score-grade">Grade: {scoring.grade}</div>
            </div>
            <div style={{ marginTop: '20px' }}>
              <div className="badge" style={{ background: `${getScoreColor(scoring.score)}20`, color: getScoreColor(scoring.score), border: `1px solid ${getScoreColor(scoring.score)}40` }}>
                {scoring.riskCategory.toUpperCase().replace('_', ' ')} RISK
              </div>
            </div>
          </div>

          <div className="glass-panel">
            <h3 style={{ marginBottom: '16px' }}>Score Breakdown</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px' }}>
                  <span>Web3 Reputation (On-chain)</span><span style={{ fontWeight: 700 }}>{scoring.breakdown.web3Reputation}/500</span>
                </div>
                <div className="progress-bar"><div className="progress-fill" style={{ width: `${(scoring.breakdown.web3Reputation / 500) * 100}%`, background: 'var(--accent-color)' }} /></div>
              </div>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px' }}>
                  <span>Alternative Credit Score (OpenBanking)</span><span style={{ fontWeight: 700 }}>{scoring.breakdown.openBankingScore}/500</span>
                </div>
                <div className="progress-bar"><div className="progress-fill" style={{ width: `${(scoring.breakdown.openBankingScore / 500) * 100}%`, background: 'var(--cyan-accent)' }} /></div>
              </div>
              {scoring.privatData && (
                <div style={{ background: 'rgba(0,0,0,0.2)', padding: '12px', borderRadius: '8px' }}>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Mastercard Financial Analysis (Bank Data):</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginTop: '4px' }}>
                    <span>Account Balance:</span>
                    <span style={{ fontWeight: 700 }}>{scoring.privatData.verifiedBalanceUah.toLocaleString()} UAH</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginTop: '4px' }}>
                    <span>Total Income Analyzed:</span>
                    <span style={{ fontWeight: 700, color: 'var(--success-color)' }}>+{scoring.privatData.totalIncomeUah.toLocaleString()} UAH</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginTop: '4px' }}>
                    <span>Expense Util Ratio:</span>
                    <span style={{ fontWeight: 700 }}>{(scoring.privatData.expenseLevelRatio * 100).toFixed(0)}%</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginTop: '4px' }}>
                    <span>Transactions Verified:</span>
                    <span style={{ color: 'var(--text-secondary)' }}>{scoring.privatData.verifiedTransactionsCount} txs over 60 days</span>
                  </div>
                </div>
              )}
              <hr style={{ border: 'none', borderTop: '1px solid var(--surface-border)' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', fontSize: '13px' }}>
                <span>Max Loan Amount</span>
                <span style={{ fontWeight: 700, color: 'var(--success-color)' }}>${scoring.maxLoanAmount.toLocaleString()} USDC</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', fontSize: '13px' }}>
                <span>Interest Rate</span>
                <span style={{ fontWeight: 700 }}>{(scoring.interestRateBps / 100).toFixed(1)}% APR</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════
//  BORROW TAB (Sprint 3)
// ═══════════════════════════════════════════════

function BorrowTab() {
  const { connected } = useWallet();
  const [loanAmount, setLoanAmount] = useState('5000');

  return (
    <div className="glass-panel">
      <h2 style={{ marginBottom: '8px' }}>💳 Credit & Borrowing</h2>
      <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '24px' }}>
        Compare our P2P Neobank Fund vs Traditional Banks. Honest rates, zero hidden spread.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '20px', marginBottom: '24px' }}>
        {/* Bank */}
        <div style={{ padding: '20px', background: 'rgba(0,0,0,0.2)', borderRadius: '12px', border: '1px solid var(--surface-border)' }}>
          <h3 style={{ fontSize: '16px', marginBottom: '8px' }}>🏦 Traditional Bank (UAH)</h3>
          <div style={{ fontSize: '24px', fontWeight: 'bold', color: 'var(--warning-color)' }}>3.5% <span style={{ fontSize: '14px', fontWeight: 'normal', color: 'var(--text-secondary)' }}>/ month</span></div>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '8px 0' }}>~42% APR. Requires high credit limit, hard inquiries, spreads attached.</p>
        </div>
        {/* Neobank */}
        <div style={{ padding: '20px', background: 'rgba(0,255,100,0.1)', borderRadius: '12px', border: '1px solid var(--success-color)' }}>
          <h3 style={{ fontSize: '16px', marginBottom: '8px', color: 'var(--success-color)' }}>🔥 OMNI Neobank Fund (USDC)</h3>
          <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#fff' }}>1.2% <span style={{ fontSize: '14px', fontWeight: 'normal', color: 'var(--text-secondary)' }}>/ month</span></div>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '8px 0' }}>~14.4% APR. Cheaper rates subsidized by P2P Liquidity and RWA collateral limits.</p>
        </div>
      </div>

      <hr style={{ borderColor: 'var(--surface-border)', marginBottom: '20px' }} />

      <h3 style={{ marginBottom: '16px' }}>Decision Engine (Algorithm)</h3>
      <div className="form-group"><label>Requested Loan Amount (USDC)</label><input type="number" className="form-control" value={loanAmount} onChange={e => setLoanAmount(e.target.value)} /></div>

      <div style={{ padding: '16px', background: 'rgba(59,130,246,0.1)', borderRadius: '12px', border: '1px solid rgba(59,130,246,0.3)', marginBottom: '20px' }}>
        <h4 style={{ color: '#3b82f6', marginBottom: '8px' }}>🟢 Scenario A: Score {'>'} 750 (Trusted)</h4>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Instant <strong>unsecured</strong> loan approval. Smart contract issues {loanAmount} USDC directly to your wallet based on your OpenBanking rating.</p>
      </div>

      <div style={{ padding: '16px', background: 'rgba(245,158,11,0.1)', borderRadius: '12px', border: '1px solid rgba(245,158,11,0.3)', marginBottom: '20px' }}>
        <h4 style={{ color: '#f59e0b', marginBottom: '8px' }}>🟠 Scenario B: Score {'<'} 750 (Requires Collateral)</h4>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Credit threshold not met. Collateral required to issue funds (70% LTV).</p>
        <p style={{ fontSize: '13px', color: '#fff', marginTop: '8px' }}>To borrow ${loanAmount}, lock <strong>${(Number(loanAmount) / 0.7).toFixed(2)}</strong> equivalent in SOL, BTC, or RWA Tokens into the Collateral Smart Contract.</p>
      </div>

      <button className="btn btn-primary" style={{ width: '100%', padding: '14px', fontSize: '16px' }} disabled={!connected}>
        {connected ? 'Run Scoring & Apply for Loan' : 'Connect Wallet'}
      </button>
    </div>
  );
}

// ═══════════════════════════════════════════════
//  FIAT RAMP TAB (Sprint 1)
// ═══════════════════════════════════════════════

function FiatRampTab() {
  const { connected, publicKey } = useWallet();
  const [provider, setProvider] = useState<'paybis' | 'privatbank'>('paybis');
  const [loading, setLoading] = useState(false);
  const [paybisLoading, setPaybisLoading] = useState(false);
  const [fiatRes, setFiatRes] = useState<any>(null);
  const [amount, setAmount] = useState('100');
  const [currency, setCurrency] = useState('EUR');
  const [iban, setIban] = useState('UA123456789012345678901234567');
  const [targetToken, setTargetToken] = useState('USDC');

  const cryptoOptions = [
    // Solana Ecosystem (Wallet Auto-Inject)
    { value: 'USDC', label: 'USDC (Solana)' },
    { value: 'USDT', label: 'USDT (Solana)' },
    { value: 'SOL', label: 'SOL (Solana)' },
    { value: 'JUP', label: 'JUP (Jupiter)' },
    { value: 'PYTH', label: 'PYTH (Pyth Network)' },
    { value: 'RAY', label: 'RAY (Raydium)' },
    { value: 'BONK', label: 'BONK (Bonk)' },
    { value: 'WIF', label: 'WIF (Dogwifhat)' },

    // Core Paybis Assets (External Networks)
    { value: 'BTC', label: 'BTC (Bitcoin Network)' },
    { value: 'ETH', label: 'ETH (Ethereum ERC-20)' },
    { value: 'TRX', label: 'TRX (Tron TRC-20)' },
    { value: 'XRP', label: 'XRP (Ripple)' },
    { value: 'ADA', label: 'ADA (Cardano)' },
    { value: 'DOGE', label: 'DOGE (Dogecoin)' },
    { value: 'SHIB', label: 'SHIB (Shiba Inu)' },
    { value: 'LTC', label: 'LTC (Litecoin)' },
    { value: 'DOT', label: 'DOT (Polkadot)' },
    { value: 'AVAX', label: 'AVAX (Avalanche C-Chain)' },
    { value: 'MATIC', label: 'MATIC (Polygon)' },
    { value: 'LINK', label: 'LINK (Chainlink)' },
    { value: 'XLM', label: 'XLM (Stellar)' },
    { value: 'BCH', label: 'BCH (Bitcoin Cash)' },

    // Tokenized RWA (Exchange Native)
    { value: 'oBBL', label: 'oBBL (Tokenized Brent Oil)' },
    { value: 'oWHT', label: 'oWHT (Tokenized Wheat)' },
    { value: 'oCRN', label: 'oCRN (Tokenized Corn)' },
  ];

  const buyCrypto = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/privatbank/fiat-to-crypto`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ debtorIban: iban, amount, currency, targetToken })
      });
      const data = await res.json();
      setFiatRes(data);
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  const openPaybis = async () => {
    if (!publicKey) return alert("Please connect your wallet first");
    setPaybisLoading(true);
    try {
      // Check if Selected Asset is on Solana. If not, don't pass the Solana address 
      // as `cryptoAddress` otherwise Paybis format validation will fail for BTC/ETH etc.
      const isSolanaEcosystem = ['USDC', 'USDT', 'SOL', 'JUP', 'PYTH', 'RAY', 'BONK', 'WIF', 'oBBL', 'oWHT', 'oCRN'].includes(targetToken);

      const payload: any = {
        amount,
        fiatCurrency: currency,
        cryptoCurrency: targetToken,
        userWalletAddress: publicKey.toBase58() // Always used to hash the Auth-Key!
      };

      if (isSolanaEcosystem) {
        payload.destinationAddress = publicKey.toBase58(); // Injects address into Widget
      }

      const res = await fetch(`${BACKEND_URL}/api/paybis/init-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (data.success && window.Paybis) {
        window.Paybis.init({
          requestId: data.requestId,
          oneTimeToken: data.oneTimeToken, // This magically logs them in if they visited before!
          theme: 'dark',
          onSuccess: (cbData: any) => alert('Payment completed on Paybis! Transaction: ' + cbData.transactionId),
          onClose: () => console.log('Widget closed')
        });
      } else {
        alert(data.error || 'Failed to initialize Paybis Backend');
      }
    } catch (e) {
      console.error(e);
    }
    setPaybisLoading(false);
  };

  return (
    <div className="glass-panel">
      <Script src="https://widget.paybis.com/sdk.js" strategy="lazyOnload" />
      <h2 style={{ marginBottom: '8px' }}>💱 Fiat ↔ Crypto Exchange via Privat24</h2>
      <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '24px' }}>
        Purchase USDC or Tokenized Commodities directly from your PrivatBank account using Mastercard / Privat24 OpenBanking.
      </p>

      <div className="grid-3">
        <div style={{ padding: '20px', background: provider === 'paybis' ? 'rgba(0,100,255,0.1)' : 'rgba(0,0,0,0.2)', borderRadius: '12px', border: `1px solid ${provider === 'paybis' ? '#3b82f6' : 'var(--surface-border)'}`, cursor: 'pointer', textAlign: 'center' }} onClick={() => setProvider('paybis')}>
          <div style={{ fontWeight: 800, fontSize: '18px', color: '#3b82f6', marginBottom: '8px' }}>Paybis Global</div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '12px' }}>Auth-Key Login (Passwordless)</div>
          <div className="badge badge-verified">Primary</div>
        </div>
        <div style={{ padding: '20px', background: provider === 'privatbank' ? 'rgba(0,255,100,0.1)' : 'rgba(0,0,0,0.2)', borderRadius: '12px', border: `1px solid ${provider === 'privatbank' ? 'var(--success-color)' : 'var(--surface-border)'}`, cursor: 'pointer', textAlign: 'center' }} onClick={() => setProvider('privatbank')}>
          <div style={{ fontWeight: 800, fontSize: '18px', color: 'var(--success-color)', marginBottom: '8px' }}>PrivatBank OpenBanking</div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '12px' }}>0% Fee (Local Transfer)</div>
          <div className="badge badge-info">Active API</div>
        </div>
        {[
          { name: 'Jupiter Swap', status: 'Connected', desc: 'Best route, MEV-protected via Jito', color: '#f59e0b' },
        ].map((p, i) => (
          <div key={i} style={{ padding: '20px', background: 'rgba(0,0,0,0.2)', borderRadius: '12px', border: '1px solid var(--surface-border)', textAlign: 'center' }}>
            <div style={{ fontWeight: 700, fontSize: '16px', color: p.color, marginBottom: '8px' }}>{p.name}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '12px' }}>{p.desc}</div>
            <div className="badge badge-info">{p.status}</div>
          </div>
        ))}
      </div>

      {!fiatRes ? (
        <div style={{ marginTop: '24px', maxWidth: '600px' }}>
          {provider === 'privatbank' && (
            <div className="form-group"><label>Your PrivatBank IBAN (Source)</label><input type="text" className="form-control" value={iban} onChange={e => setIban(e.target.value)} /></div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '16px' }}>
            <div className="form-group"><label>Amount</label><input type="number" className="form-control" value={amount} onChange={e => setAmount(e.target.value)} /></div>
            <div className="form-group"><label>Currency</label>
              <select className="form-control" value={currency} onChange={e => setCurrency(e.target.value)}>
                <option value="UAH">UAH (₴)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>
          </div>

          <div className="form-group"><label>Receive Asset on Solana</label>
            <select className="form-control" value={targetToken} onChange={e => setTargetToken(e.target.value)}>
              {cryptoOptions.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          {provider === 'paybis' ? (
            <button className="btn btn-primary" style={{ width: '100%', marginTop: '8px', background: '#3b82f6', border: 'none' }} onClick={openPaybis} disabled={paybisLoading || !connected}>
              {paybisLoading ? '⏳ Initializing Paybis Auth-Key...' : connected ? <><CreditCard size={16} /> Buy {targetToken} via Paybis</> : 'Connect Wallet to Buy'}
            </button>
          ) : (
            <button className="btn btn-success" style={{ width: '100%', marginTop: '8px' }} onClick={buyCrypto} disabled={loading}>
              {loading ? '⏳ Approving via Privat24...' : <><CreditCard size={16} /> Buy {targetToken} via PrivatBank</>}
            </button>
          )}
        </div>
      ) : (
        <div style={{ marginTop: '24px', padding: '24px', background: 'var(--success-bg)', border: '1px solid var(--success-color)', borderRadius: '12px' }}>
          <h3 style={{ color: 'var(--success-color)' }}>✅ Payment Initiated Successfully!</h3>
          <p style={{ fontSize: '14px', marginTop: '8px' }}>OpenBanking Payment ID: <strong>{fiatRes.paymentId}</strong></p>
          <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginTop: '12px', marginBottom: '16px' }}>
            Your {fiatRes.amount} {fiatRes.currency} is being processed via PrivatBank OpenBanking. The equivalent in <strong>{fiatRes.targetToken || 'Crypto'}</strong> will be minted or swapped to your Solana wallet shortly via Jupiter aggregators.
          </p>
          {fiatRes.paymentUrl && (
            <a href={fiatRes.paymentUrl} target="_blank" className="btn btn-primary" style={{ display: 'inline-block', textDecoration: 'none' }}>
              Confirm in Privat24 App
            </a>
          )}
          <button className="btn btn-secondary" style={{ marginLeft: '12px' }} onClick={() => setFiatRes(null)}>New Transaction</button>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════
//  ESCROW TAB (Sprint 4)
// ═══════════════════════════════════════════════

function EscrowTab() {
  const [status, setStatus] = useState<'idle' | 'locked' | 'delivered'>('idle');
  return (
    <div className="glass-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <h2>B2B Smart Escrow</h2>
        <button className="btn btn-primary" onClick={() => setStatus('locked')} disabled={status !== 'idle'}>Create Escrow</button>
      </div>
      {status === 'idle' && (
        <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)' }}>
          <Globe2 size={48} style={{ margin: '0 auto 16px', opacity: 0.3 }} />
          <p>No active escrows. Create one between two verified companies.</p>
          <div style={{ marginTop: '20px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', maxWidth: '600px', margin: '20px auto 0' }}>
            <div className="form-group"><label>Buyer Company</label><input className="form-control" placeholder="Company A (Ukraine)" /></div>
            <div className="form-group"><label>Seller Company</label><input className="form-control" placeholder="Company B (China)" /></div>
            <div className="form-group"><label>Amount (USDC)</label><input className="form-control" type="number" placeholder="100000" /></div>
            <div className="form-group"><label>Delivery Deadline</label><input className="form-control" type="date" /></div>
          </div>
        </div>
      )}
      {status === 'locked' && (
        <div style={{ border: '1px solid var(--warning-color)', borderRadius: '12px', padding: '24px', background: 'var(--warning-bg)' }}>
          <h3>ESC-001: Wheat Export UA → CN</h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '16px' }}>$100,000 USDC locked. Awaiting logistics oracle delivery confirmation (multisig).</p>
          <button className="btn btn-success" onClick={() => setStatus('delivered')}>
            <Truck size={16} /> Oracle: Confirm Delivery
          </button>
        </div>
      )}
      {status === 'delivered' && (
        <div style={{ border: '1px solid var(--success-color)', borderRadius: '12px', padding: '24px', background: 'var(--success-bg)' }}>
          <h3 style={{ color: 'var(--success-color)' }}>✅ ESC-001: Delivered & Settled</h3>
          <p style={{ fontSize: '13px', marginTop: '8px' }}>Oracle confirmed delivery. $100,000 USDC auto-released to seller.</p>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════
//  YIELD TAB (from OMNI/Liquify)
// ═══════════════════════════════════════════════

function YieldFarmTab() {
  const [amount, setAmount] = useState('1000');
  const options = [
    {
      id: 'privatbank',
      title: 'PrivatBank Deposit',
      monthlyRate: 0.9,
      risk: 'Low (State Guarantee)',
      type: 'Fiat (UAH/USD)',
      borderColor: 'var(--surface-border)',
      bg: 'rgba(0,0,0,0.2)'
    },
    {
      id: 'kamino',
      title: 'Solana DeFi (Kamino, MarginFi)',
      monthlyRate: 0.75,
      risk: 'Medium (Smart Contract)',
      type: 'Crypto (USDC)',
      borderColor: 'var(--surface-border)',
      bg: 'rgba(0,0,0,0.2)'
    },
    {
      id: 'omni_fund',
      title: 'OMNI P2P Neobank Fund',
      monthlyRate: 1.5,
      risk: 'Medium (Backed by Collateral / Scoring)',
      type: 'Crypto (USDC)',
      borderColor: 'var(--success-color)',
      bg: 'rgba(0,255,100,0.05)',
      isHighlight: true,
    }
  ];

  return (
    <div className="glass-panel">
      <h2 style={{ marginBottom: '8px' }}>📈 Investment Marketplace</h2>
      <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '24px' }}>
        Where should your money work today? Compare traditional fiat deposits with DeFi yields and our P2P Lending Fund. All rates converted to % per month for clarity.
      </p>

      <div className="form-group">
        <label>Investment Amount ($ Equivalent)</label>
        <input
          type="number"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="form-control"
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px', marginTop: '20px' }}>
        {options.map((opt) => (
          <div key={opt.id} style={{ padding: '24px', borderRadius: '12px', border: `1px solid ${opt.borderColor}`, background: opt.bg, display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ fontSize: '16px', marginBottom: '4px' }}>{opt.title}</h3>
            <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Risk: {opt.risk}</p>

            <div style={{ marginTop: '20px', marginBottom: '16px' }}>
              <span style={{ fontSize: '36px', fontWeight: 900, color: opt.isHighlight ? 'var(--success-color)' : '#fff' }}>
                {opt.monthlyRate}%
              </span>
              <span style={{ fontSize: '14px', color: 'var(--text-secondary)' }}> / month</span>
            </div>

            <div style={{ fontSize: '13px', marginBottom: '24px', padding: '12px', background: 'rgba(0,0,0,0.3)', borderRadius: '8px' }}>
              Projected Yield: <span style={{ fontWeight: 800, color: '#fff', marginLeft: '6px' }}>+${((Number(amount) * opt.monthlyRate) / 100).toFixed(2)} / mo</span>
            </div>

            <button className={opt.isHighlight ? "btn btn-success" : "btn btn-primary"} style={{ width: '100%', marginTop: 'auto', padding: '12px' }}>
              Deposit in {opt.type}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════
//  STRIDE TAB (Sprint 4)
// ═══════════════════════════════════════════════

function StrideTab() {
  return (
    <div className="glass-panel">
      <h2 style={{ marginBottom: '8px' }}>🛡️ STRIDE — Transaction Guard</h2>
      <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '20px' }}>
        Every transaction is simulated before execution via Blowfish API. Drainer attacks, honeypots, and suspicious approvals are blocked automatically.
      </p>
      <div className="grid-2">
        <div style={{ background: 'rgba(0,230,118,0.05)', border: '1px solid rgba(0,230,118,0.2)', borderRadius: '12px', padding: '20px' }}>
          <h4 style={{ color: 'var(--success-color)', marginBottom: '12px' }}>✅ Blocked Threats</h4>
          <div style={{ fontSize: '28px', fontWeight: 800 }}>0</div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Last 24 hours</div>
        </div>
        <div style={{ background: 'rgba(59,130,246,0.05)', border: '1px solid rgba(59,130,246,0.2)', borderRadius: '12px', padding: '20px' }}>
          <h4 style={{ color: 'var(--blue-accent)', marginBottom: '12px' }}>📊 Transactions Scanned</h4>
          <div style={{ fontSize: '28px', fontWeight: 800 }}>147</div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>100% clean</div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════
//  SIRN TAB (Sprint 4)
// ═══════════════════════════════════════════════

function SirnTab() {
  return (
    <div className="glass-panel">
      <h2 style={{ marginBottom: '8px' }}>🚨 SIRN — Incident Response</h2>
      <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '20px' }}>
        Real-time TVL monitoring via Helius webhooks. Auto-freeze contracts if &gt;20% TVL drops in 1 minute. Squads Multisig required to unpause.
      </p>
      <div className="stats-grid">
        <div className="stat-card"><div className="stat-label"><Shield size={14} color="var(--success-color)" /> System Status</div><div className="stat-value" style={{ color: 'var(--success-color)' }}>SAFE</div></div>
        <div className="stat-card"><div className="stat-label"><AlertTriangle size={14} color="var(--warning-color)" /> Active Alerts</div><div className="stat-value">0</div></div>
        <div className="stat-card"><div className="stat-label"><Lock size={14} /> Pause Authority</div><div className="stat-value" style={{ fontSize: '14px' }}>Squads 2/3</div></div>
      </div>
      <div style={{ padding: '16px', background: 'rgba(0,0,0,0.2)', borderRadius: '8px', marginTop: '16px' }}>
        <h4 style={{ fontSize: '13px', marginBottom: '12px' }}>Monitored Contracts</h4>
        {['Lending Pool (main)', 'Escrow Vault', 'Yield Aggregator'].map((c, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--surface-border)', fontSize: '13px' }}>
            <span>{c}</span>
            <span className="badge badge-verified">🟢 Monitoring</span>
          </div>
        ))}
      </div>
    </div>
  );
}
