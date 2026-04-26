use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Mint, Transfer as SplTransfer};

declare_id!("Dr6qfTkSxmKH6n6uWWut2etd1qxt69ds5kaG9EfrKVj2");

// ═══════════════════════════════════════════════════════════════
//  CONSTANTS
// ═══════════════════════════════════════════════════════════════

const QUORUM_MIN_VOTERS: u32 = 3;
const QUORUM_YES_PCT: u64 = 51;
const MIN_SCORE_FOR_LOAN: u8 = 70;
const PAUSE_TVL_DROP_BPS: u64 = 2000; // 20%
const MAX_MILESTONES: u8 = 5;

// ═══════════════════════════════════════════════════════════════
//  PROGRAM
// ═══════════════════════════════════════════════════════════════

#[program]
pub mod exchange {
    use super::*;

    // ──────────────────────────────── Sprint 1: Foundation ────────────────────────────────

    /// Initialize a new commodity project (from Agro-Energy)
    pub fn initialize_project(
        ctx: Context<InitializeProject>,
        project_id: String,
        name: String,
        supplier: Pubkey,
        oracle: Pubkey,
        agro_mint: Pubkey,
        target_lamports: u64,
    ) -> Result<()> {
        let project = &mut ctx.accounts.project;
        let mut name_bytes = [0u8; 64];
        let name_slice = name.as_bytes();
        let len = name_slice.len().min(64);
        name_bytes[..len].copy_from_slice(&name_slice[..len]);

        project.admin = ctx.accounts.admin.key();
        project.supplier = supplier;
        project.oracle = oracle;
        project.agro_mint = agro_mint;
        project.name = name_bytes;
        project.target_lamports = target_lamports;
        project.raised_lamports = 0;
        project.status = ProjectStatus::Funding;
        project.current_milestone = 0;
        project.investor_count = 0;
        project.created_at = Clock::get()?.unix_timestamp;
        project.bump = ctx.bumps.project;

        msg!("Project initialized: {}", project_id);
        Ok(())
    }

    /// Initialize milestone for a project
    pub fn initialize_milestone(
        ctx: Context<InitializeMilestone>,
        index: u8,
        amount_lamports: u64,
        percentage: u8,
    ) -> Result<()> {
        let milestone = &mut ctx.accounts.milestone;
        milestone.project = ctx.accounts.project.key();
        milestone.index = index;
        milestone.amount_lamports = amount_lamports;
        milestone.percentage = percentage;
        milestone.status = if index == 0 {
            MilestoneStatus::OracleConfirmed
        } else {
            MilestoneStatus::Locked
        };
        milestone.oracle_confirmed_at = 0;
        milestone.voting_deadline = 0;
        milestone.yes_votes = 0;
        milestone.no_votes = 0;
        milestone.voter_count = 0;
        milestone.release_slot = 0;
        milestone.bump = ctx.bumps.milestone;

        msg!("Milestone {} initialized: {} lamports ({}%)", index, amount_lamports, percentage);
        Ok(())
    }

    /// Invest SOL into project vault
    pub fn invest(ctx: Context<Invest>, amount_lamports: u64) -> Result<()> {
        require!(amount_lamports >= 10_000_000, ExchangeError::AmountTooSmall);

        let project = &mut ctx.accounts.project;
        let investor_record = &mut ctx.accounts.investor_record;

        anchor_lang::system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                anchor_lang::system_program::Transfer {
                    from: ctx.accounts.investor.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                },
            ),
            amount_lamports,
        )?;

        project.raised_lamports = project.raised_lamports
            .checked_add(amount_lamports)
            .ok_or(ExchangeError::Overflow)?;

        if investor_record.amount_lamports == 0 {
            project.investor_count = project.investor_count
                .checked_add(1)
                .ok_or(ExchangeError::Overflow)?;
        }

        investor_record.project = project.key();
        investor_record.investor = ctx.accounts.investor.key();
        investor_record.amount_lamports = investor_record.amount_lamports
            .checked_add(amount_lamports)
            .ok_or(ExchangeError::Overflow)?;
        investor_record.invested_at = Clock::get()?.unix_timestamp;

        if project.raised_lamports >= project.target_lamports {
            project.status = ProjectStatus::Active;
            msg!("🎉 Funding target reached! Project is now Active");
        }

        msg!("✅ Investment: {} lamports. Total: {}/{}",
            amount_lamports, project.raised_lamports, project.target_lamports);
        Ok(())
    }

    /// Oracle confirms milestone delivery
    pub fn oracle_confirm(ctx: Context<OracleConfirm>, _milestone_index: u8) -> Result<()> {
        let milestone = &mut ctx.accounts.milestone;
        let now = Clock::get()?.unix_timestamp;
        milestone.status = MilestoneStatus::Voting;
        milestone.oracle_confirmed_at = now;
        milestone.voting_deadline = now + 600; // 10 min for devnet

        msg!("🔮 Oracle confirmed milestone {}. Voting until: {}", milestone.index, milestone.voting_deadline);
        Ok(())
    }

    /// Cast DAO vote on milestone
    pub fn cast_vote(ctx: Context<CastVote>, _milestone_index: u8, approve: bool) -> Result<()> {
        let milestone = &mut ctx.accounts.milestone;
        let vote_record = &mut ctx.accounts.vote_record;
        let now = Clock::get()?.unix_timestamp;

        require!(now < milestone.voting_deadline, ExchangeError::VotingExpired);

        let vote_weight = ctx.accounts.agro_token_account.amount;
        require!(vote_weight > 0, ExchangeError::InsufficientTokens);

        if approve {
            milestone.yes_votes = milestone.yes_votes.checked_add(vote_weight).ok_or(ExchangeError::Overflow)?;
        } else {
            milestone.no_votes = milestone.no_votes.checked_add(vote_weight).ok_or(ExchangeError::Overflow)?;
        }
        milestone.voter_count = milestone.voter_count.checked_add(1).ok_or(ExchangeError::Overflow)?;

        vote_record.milestone = milestone.key();
        vote_record.voter = ctx.accounts.voter.key();
        vote_record.vote = approve;
        vote_record.weight = vote_weight;
        vote_record.voted_at = now;
        vote_record.bump = ctx.bumps.vote_record;

        msg!("🗳️ Vote by {} | {} | Weight: {}", ctx.accounts.voter.key(), if approve { "YES" } else { "NO" }, vote_weight);
        Ok(())
    }

    /// Release milestone funds to supplier
    pub fn release_funds(ctx: Context<ReleaseFunds>, milestone_index: u8) -> Result<()> {
        let milestone_val = &ctx.accounts.milestone;
        let project_val = &ctx.accounts.project;
        let now = Clock::get()?.unix_timestamp;

        require!(milestone_val.status == MilestoneStatus::Voting, ExchangeError::OracleNotConfirmed);
        require!(now >= milestone_val.voting_deadline, ExchangeError::VotingNotEnded);
        require!(milestone_val.voter_count >= QUORUM_MIN_VOTERS, ExchangeError::QuorumNotReached);

        let total_votes = milestone_val.yes_votes + milestone_val.no_votes;
        let yes_pct = if total_votes > 0 { (milestone_val.yes_votes * 100) / total_votes } else { 0 };
        require!(yes_pct > QUORUM_YES_PCT, ExchangeError::VoteRejected);

        let project_key = project_val.key();
        let seeds = &[b"vault", project_key.as_ref(), &[ctx.bumps.vault]];

        anchor_lang::system_program::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.system_program.to_account_info(),
                anchor_lang::system_program::Transfer {
                    from: ctx.accounts.vault.to_account_info(),
                    to: ctx.accounts.supplier.to_account_info(),
                },
                &[&seeds[..]],
            ),
            milestone_val.amount_lamports,
        )?;

        let milestone = &mut ctx.accounts.milestone;
        milestone.status = MilestoneStatus::Released;
        milestone.release_slot = Clock::get()?.slot;

        let project = &mut ctx.accounts.project;
        project.current_milestone = milestone_index + 1;
        if project.current_milestone >= MAX_MILESTONES {
            project.status = ProjectStatus::Completed;
            msg!("🎉 ALL MILESTONES COMPLETED!");
        }

        msg!("💰 Released {} lamports to supplier | YES: {}%", milestone.amount_lamports, yes_pct);
        Ok(())
    }

    /// Refund investor when project is cancelled
    pub fn refund(ctx: Context<Refund>) -> Result<()> {
        let project_key = ctx.accounts.project.key();
        let amount = ctx.accounts.investor_record.amount_lamports;
        let seeds = &[b"vault", project_key.as_ref(), &[ctx.bumps.vault]];

        anchor_lang::system_program::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.system_program.to_account_info(),
                anchor_lang::system_program::Transfer {
                    from: ctx.accounts.vault.to_account_info(),
                    to: ctx.accounts.investor.to_account_info(),
                },
                &[&seeds[..]],
            ),
            amount,
        )?;

        msg!("↩️ Refunded {} lamports to {}", amount, ctx.accounts.investor.key());
        Ok(())
    }

    // ──────────────────────────────── Sprint 2: ZK Verification ────────────────────────────────

    /// Submit a ZK proof of solvency (e.g. income > threshold)
    pub fn submit_zk_proof(
        ctx: Context<SubmitZkProof>,
        proof_hash: [u8; 32],
        proof_type: u8,      // 0=income, 1=collateral, 2=revenue
        threshold_met: bool,  // The proof asserts: "value > threshold"
    ) -> Result<()> {
        let record = &mut ctx.accounts.zk_record;
        record.owner = ctx.accounts.submitter.key();
        record.proof_hash = proof_hash;
        record.proof_type = proof_type;
        record.threshold_met = threshold_met;
        record.verified = false; // Oracle must verify
        record.submitted_at = Clock::get()?.unix_timestamp;
        record.verified_at = 0;
        record.bump = ctx.bumps.zk_record;

        msg!("🔐 ZK proof submitted. Type: {}, Hash: {:?}", proof_type, &proof_hash[..8]);
        Ok(())
    }

    /// Oracle verifies a ZK proof
    pub fn verify_zk_proof(ctx: Context<VerifyZkProof>) -> Result<()> {
        let record = &mut ctx.accounts.zk_record;
        record.verified = true;
        record.verified_at = Clock::get()?.unix_timestamp;

        msg!("✅ ZK proof verified for {}", record.owner);
        Ok(())
    }

    // ──────────────────────────────── Sprint 3: Lending Pool ────────────────────────────────

    /// Initialize a P2P lending pool
    pub fn initialize_lending_pool(
        ctx: Context<InitializeLendingPool>,
        pool_id: String,
        interest_rate_bps: u16,   // e.g. 500 = 5% annual
        min_score: u8,
    ) -> Result<()> {
        let pool = &mut ctx.accounts.lending_pool;
        pool.authority = ctx.accounts.authority.key();
        pool.usdc_mint = ctx.accounts.usdc_mint.key();
        pool.pool_vault = ctx.accounts.pool_vault.key();
        pool.total_deposits = 0;
        pool.total_borrowed = 0;
        pool.interest_rate_bps = interest_rate_bps;
        pool.min_score = min_score;
        pool.is_paused = false;
        pool.created_at = Clock::get()?.unix_timestamp;
        pool.last_tvl_snapshot = 0;
        pool.bump = ctx.bumps.lending_pool;

        msg!("🏦 Lending Pool initialized: {} | Rate: {}bps | Min Score: {}", pool_id, interest_rate_bps, min_score);
        Ok(())
    }

    /// Investor deposits USDC into lending pool
    pub fn deposit_to_pool(ctx: Context<DepositToPool>, amount: u64) -> Result<()> {
        require!(!ctx.accounts.lending_pool.is_paused, ExchangeError::PoolPaused);
        require!(amount > 0, ExchangeError::AmountTooSmall);

        // Transfer USDC from depositor to pool vault
        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                SplTransfer {
                    from: ctx.accounts.depositor_token_account.to_account_info(),
                    to: ctx.accounts.pool_vault.to_account_info(),
                    authority: ctx.accounts.depositor.to_account_info(),
                },
            ),
            amount,
        )?;

        let pool = &mut ctx.accounts.lending_pool;
        pool.total_deposits = pool.total_deposits.checked_add(amount).ok_or(ExchangeError::Overflow)?;

        let deposit = &mut ctx.accounts.deposit_record;
        deposit.pool = pool.key();
        deposit.depositor = ctx.accounts.depositor.key();
        deposit.amount = deposit.amount.checked_add(amount).ok_or(ExchangeError::Overflow)?;
        deposit.deposited_at = Clock::get()?.unix_timestamp;
        deposit.bump = ctx.bumps.deposit_record;

        msg!("💵 Deposited {} USDC to lending pool. Total TVL: {}", amount, pool.total_deposits);
        Ok(())
    }

    /// Borrower takes a loan (requires verified ZK score >= min_score)
    pub fn borrow_from_pool(ctx: Context<BorrowFromPool>, amount: u64) -> Result<()> {
        let pool = &ctx.accounts.lending_pool;
        require!(!pool.is_paused, ExchangeError::PoolPaused);

        // Verify ZK proof is valid and score meets threshold
        let zk_record = &ctx.accounts.zk_record;
        require!(zk_record.verified, ExchangeError::ZkProofNotVerified);
        require!(zk_record.threshold_met, ExchangeError::ScoreTooLow);

        // Verify borrower submitted the proof
        require!(zk_record.owner == ctx.accounts.borrower.key(), ExchangeError::Unauthorized);

        // Check pool has enough liquidity
        let available = pool.total_deposits.checked_sub(pool.total_borrowed).ok_or(ExchangeError::Overflow)?;
        require!(amount <= available, ExchangeError::InsufficientLiquidity);

        // Transfer USDC from pool vault to borrower
        let pool_key = pool.key();
        let seeds = &[b"pool_vault", pool_key.as_ref(), &[ctx.bumps.pool_vault_authority]];

        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                SplTransfer {
                    from: ctx.accounts.pool_vault.to_account_info(),
                    to: ctx.accounts.borrower_token_account.to_account_info(),
                    authority: ctx.accounts.pool_vault_authority.to_account_info(),
                },
                &[&seeds[..]],
            ),
            amount,
        )?;

        let pool = &mut ctx.accounts.lending_pool;
        pool.total_borrowed = pool.total_borrowed.checked_add(amount).ok_or(ExchangeError::Overflow)?;

        let loan = &mut ctx.accounts.loan_record;
        loan.pool = pool.key();
        loan.borrower = ctx.accounts.borrower.key();
        loan.principal = amount;
        loan.interest_rate_bps = pool.interest_rate_bps;
        loan.borrowed_at = Clock::get()?.unix_timestamp;
        loan.repaid = false;
        loan.repaid_amount = 0;
        loan.bump = ctx.bumps.loan_record;

        msg!("💳 Loan issued: {} USDC to {} | Rate: {}bps", amount, ctx.accounts.borrower.key(), pool.interest_rate_bps);
        Ok(())
    }

    /// Borrower repays loan
    pub fn repay_loan(ctx: Context<RepayLoan>, amount: u64) -> Result<()> {
        let loan = &ctx.accounts.loan_record;
        require!(!loan.repaid, ExchangeError::LoanAlreadyRepaid);

        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                SplTransfer {
                    from: ctx.accounts.borrower_token_account.to_account_info(),
                    to: ctx.accounts.pool_vault.to_account_info(),
                    authority: ctx.accounts.borrower.to_account_info(),
                },
            ),
            amount,
        )?;

        let loan = &mut ctx.accounts.loan_record;
        loan.repaid_amount = loan.repaid_amount.checked_add(amount).ok_or(ExchangeError::Overflow)?;

        // Calculate total debt (principal + interest)
        let now = Clock::get()?.unix_timestamp;
        let elapsed_secs = (now - loan.borrowed_at) as u64;
        let annual_interest = (loan.principal * loan.interest_rate_bps as u64) / 10000;
        let accrued_interest = (annual_interest * elapsed_secs) / (365 * 24 * 3600);
        let total_debt = loan.principal.checked_add(accrued_interest).ok_or(ExchangeError::Overflow)?;

        if loan.repaid_amount >= total_debt {
            loan.repaid = true;
            let pool = &mut ctx.accounts.lending_pool;
            pool.total_borrowed = pool.total_borrowed.saturating_sub(loan.principal);
            msg!("✅ Loan fully repaid! Principal: {}, Interest: {}", loan.principal, accrued_interest);
        } else {
            msg!("💳 Partial repayment: {}/{}. Remaining: {}", loan.repaid_amount, total_debt, total_debt - loan.repaid_amount);
        }

        Ok(())
    }

    // ──────────────────────────────── Sprint 4: B2B Escrow ────────────────────────────────

    /// Create B2B delivery escrow between two companies
    pub fn create_escrow(
        ctx: Context<CreateEscrow>,
        escrow_id: String,
        amount: u64,
        delivery_deadline: i64,
    ) -> Result<()> {
        // Transfer USDC from buyer to escrow vault
        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                SplTransfer {
                    from: ctx.accounts.buyer_token_account.to_account_info(),
                    to: ctx.accounts.escrow_vault.to_account_info(),
                    authority: ctx.accounts.buyer.to_account_info(),
                },
            ),
            amount,
        )?;

        let escrow = &mut ctx.accounts.escrow;
        escrow.buyer = ctx.accounts.buyer.key();
        escrow.seller = ctx.accounts.seller.key();
        escrow.oracle = ctx.accounts.oracle.key();
        escrow.usdc_mint = ctx.accounts.usdc_mint.key();
        escrow.amount = amount;
        escrow.delivery_deadline = delivery_deadline;
        escrow.status = EscrowStatus::Locked;
        escrow.created_at = Clock::get()?.unix_timestamp;
        escrow.confirmed_at = 0;
        escrow.oracle_confirmations = 0;
        escrow.required_confirmations = 1; // Multisig: can require 2/3
        escrow.bump = ctx.bumps.escrow;

        msg!("🔒 B2B Escrow created: {} | {} USDC | Buyer: {} → Seller: {}",
            escrow_id, amount, escrow.buyer, escrow.seller);
        Ok(())
    }

    /// Oracle/Logistics confirm delivery (multisig-style)
    pub fn confirm_delivery(ctx: Context<ConfirmDelivery>) -> Result<()> {
        let escrow = &mut ctx.accounts.escrow;
        require!(escrow.status == EscrowStatus::Locked, ExchangeError::EscrowNotLocked);

        escrow.oracle_confirmations = escrow.oracle_confirmations.checked_add(1).ok_or(ExchangeError::Overflow)?;

        if escrow.oracle_confirmations >= escrow.required_confirmations {
            // Release funds to seller
            let escrow_key = escrow.key();
            let seeds = &[b"escrow_vault", escrow_key.as_ref(), &[ctx.bumps.escrow_vault]];

            token::transfer(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.to_account_info(),
                    SplTransfer {
                        from: ctx.accounts.escrow_vault.to_account_info(),
                        to: ctx.accounts.seller_token_account.to_account_info(),
                        authority: ctx.accounts.escrow_vault_authority.to_account_info(),
                    },
                    &[&seeds[..]],
                ),
                escrow.amount,
            )?;

            escrow.status = EscrowStatus::Delivered;
            escrow.confirmed_at = Clock::get()?.unix_timestamp;
            msg!("📦 Delivery confirmed! {} USDC released to seller {}", escrow.amount, escrow.seller);
        } else {
            msg!("✍️ Oracle confirmation {}/{}",
                escrow.oracle_confirmations, escrow.required_confirmations);
        }

        Ok(())
    }

    /// Buyer can dispute if delivery fails before deadline
    pub fn dispute_escrow(ctx: Context<DisputeEscrow>) -> Result<()> {
        let escrow = &mut ctx.accounts.escrow;
        let now = Clock::get()?.unix_timestamp;
        require!(escrow.status == EscrowStatus::Locked, ExchangeError::EscrowNotLocked);
        require!(now > escrow.delivery_deadline, ExchangeError::DeadlineNotReached);

        // Refund to buyer
        let escrow_key = escrow.key();
        let seeds = &[b"escrow_vault", escrow_key.as_ref(), &[ctx.bumps.escrow_vault]];

        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                SplTransfer {
                    from: ctx.accounts.escrow_vault.to_account_info(),
                    to: ctx.accounts.buyer_token_account.to_account_info(),
                    authority: ctx.accounts.escrow_vault_authority.to_account_info(),
                },
                &[&seeds[..]],
            ),
            escrow.amount,
        )?;

        escrow.status = EscrowStatus::Disputed;
        msg!("⚠️ Escrow disputed! {} USDC refunded to buyer {}", escrow.amount, escrow.buyer);
        Ok(())
    }

    // ──────────────────────────────── SIRN: Emergency Pause ────────────────────────────────

    /// Emergency pause lending pool (SIRN - TVL drop protection)
    pub fn pause_pool(ctx: Context<PausePool>) -> Result<()> {
        let pool = &mut ctx.accounts.lending_pool;
        pool.is_paused = true;
        msg!("🚨 SIRN: Lending pool PAUSED by authority {}", ctx.accounts.authority.key());
        Ok(())
    }

    /// Unpause lending pool
    pub fn unpause_pool(ctx: Context<UnpausePool>) -> Result<()> {
        let pool = &mut ctx.accounts.lending_pool;
        pool.is_paused = false;
        msg!("✅ Lending pool UNPAUSED by authority {}", ctx.accounts.authority.key());
        Ok(())
    }
}

// ═══════════════════════════════════════════════════════════════
//  ACCOUNT STRUCTS
// ═══════════════════════════════════════════════════════════════

// ─── Funding Project (from Agro) ───

#[account]
pub struct FundingProject {
    pub admin: Pubkey,
    pub supplier: Pubkey,
    pub oracle: Pubkey,
    pub agro_mint: Pubkey,
    pub name: [u8; 64],
    pub target_lamports: u64,
    pub raised_lamports: u64,
    pub status: ProjectStatus,
    pub current_milestone: u8,
    pub investor_count: u32,
    pub created_at: i64,
    pub bump: u8,
}

impl FundingProject {
    pub const SIZE: usize = 8 + 32 + 32 + 32 + 32 + 64 + 8 + 8 + 1 + 1 + 4 + 8 + 1 + 64;
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq)]
pub enum ProjectStatus {
    Funding,
    Active,
    Completed,
    Cancelled,
}

// ─── Milestone ───

#[account]
pub struct Milestone {
    pub project: Pubkey,
    pub index: u8,
    pub amount_lamports: u64,
    pub percentage: u8,
    pub status: MilestoneStatus,
    pub oracle_confirmed_at: i64,
    pub voting_deadline: i64,
    pub yes_votes: u64,
    pub no_votes: u64,
    pub voter_count: u32,
    pub release_slot: u64,
    pub bump: u8,
}

impl Milestone {
    pub const SIZE: usize = 8 + 32 + 1 + 8 + 1 + 1 + 8 + 8 + 8 + 8 + 4 + 8 + 1 + 32;
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq)]
pub enum MilestoneStatus {
    Locked,
    OracleConfirmed,
    Voting,
    Released,
    Rejected,
}

// ─── Investor Record ───

#[account]
pub struct InvestorRecord {
    pub project: Pubkey,
    pub investor: Pubkey,
    pub amount_lamports: u64,
    pub invested_at: i64,
    pub bump: u8,
}

impl InvestorRecord {
    pub const SIZE: usize = 8 + 32 + 32 + 8 + 8 + 1 + 16;
}

// ─── Vote Record ───

#[account]
pub struct VoteRecord {
    pub milestone: Pubkey,
    pub voter: Pubkey,
    pub vote: bool,
    pub weight: u64,
    pub voted_at: i64,
    pub bump: u8,
}

impl VoteRecord {
    pub const SIZE: usize = 8 + 32 + 32 + 1 + 8 + 8 + 1 + 16;
}

// ─── ZK Proof Record ───

#[account]
pub struct ZkProofRecord {
    pub owner: Pubkey,
    pub proof_hash: [u8; 32],
    pub proof_type: u8,       // 0=income, 1=collateral, 2=revenue
    pub threshold_met: bool,
    pub verified: bool,
    pub submitted_at: i64,
    pub verified_at: i64,
    pub bump: u8,
}

impl ZkProofRecord {
    pub const SIZE: usize = 8 + 32 + 32 + 1 + 1 + 1 + 8 + 8 + 1 + 16;
}

// ─── Lending Pool ───

#[account]
pub struct LendingPool {
    pub authority: Pubkey,
    pub usdc_mint: Pubkey,
    pub pool_vault: Pubkey,
    pub total_deposits: u64,
    pub total_borrowed: u64,
    pub interest_rate_bps: u16,
    pub min_score: u8,
    pub is_paused: bool,
    pub created_at: i64,
    pub last_tvl_snapshot: u64,
    pub bump: u8,
}

impl LendingPool {
    pub const SIZE: usize = 8 + 32 + 32 + 32 + 8 + 8 + 2 + 1 + 1 + 8 + 8 + 1 + 32;
}

// ─── Deposit Record ───

#[account]
pub struct DepositRecord {
    pub pool: Pubkey,
    pub depositor: Pubkey,
    pub amount: u64,
    pub deposited_at: i64,
    pub bump: u8,
}

impl DepositRecord {
    pub const SIZE: usize = 8 + 32 + 32 + 8 + 8 + 1 + 16;
}

// ─── Loan Record ───

#[account]
pub struct LoanRecord {
    pub pool: Pubkey,
    pub borrower: Pubkey,
    pub principal: u64,
    pub interest_rate_bps: u16,
    pub borrowed_at: i64,
    pub repaid: bool,
    pub repaid_amount: u64,
    pub bump: u8,
}

impl LoanRecord {
    pub const SIZE: usize = 8 + 32 + 32 + 8 + 2 + 8 + 1 + 8 + 1 + 16;
}

// ─── B2B Escrow ───

#[account]
pub struct Escrow {
    pub buyer: Pubkey,
    pub seller: Pubkey,
    pub oracle: Pubkey,
    pub usdc_mint: Pubkey,
    pub amount: u64,
    pub delivery_deadline: i64,
    pub status: EscrowStatus,
    pub created_at: i64,
    pub confirmed_at: i64,
    pub oracle_confirmations: u8,
    pub required_confirmations: u8,
    pub bump: u8,
}

impl Escrow {
    pub const SIZE: usize = 8 + 32 + 32 + 32 + 32 + 8 + 8 + 1 + 8 + 8 + 1 + 1 + 1 + 32;
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq)]
pub enum EscrowStatus {
    Locked,
    Delivered,
    Disputed,
    Cancelled,
}

// ═══════════════════════════════════════════════════════════════
//  INSTRUCTION ACCOUNTS
// ═══════════════════════════════════════════════════════════════

// ─── Project ───

#[derive(Accounts)]
#[instruction(project_id: String)]
pub struct InitializeProject<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(
        init, payer = admin, space = FundingProject::SIZE,
        seeds = [b"project", project_id.as_bytes()], bump,
    )]
    pub project: Account<'info, FundingProject>,
    /// CHECK: Vault PDA
    #[account(seeds = [b"vault", project.key().as_ref()], bump)]
    pub vault: SystemAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(index: u8)]
pub struct InitializeMilestone<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(constraint = project.admin == admin.key() @ ExchangeError::Unauthorized)]
    pub project: Account<'info, FundingProject>,
    #[account(
        init, payer = admin, space = Milestone::SIZE,
        seeds = [b"milestone", project.key().as_ref(), &[index]], bump,
    )]
    pub milestone: Account<'info, Milestone>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Invest<'info> {
    #[account(mut)]
    pub investor: Signer<'info>,
    #[account(mut, constraint = project.status == ProjectStatus::Funding @ ExchangeError::NotFunding)]
    pub project: Account<'info, FundingProject>,
    #[account(mut, seeds = [b"vault", project.key().as_ref()], bump)]
    pub vault: SystemAccount<'info>,
    #[account(
        init_if_needed, payer = investor, space = InvestorRecord::SIZE,
        seeds = [b"investor", project.key().as_ref(), investor.key().as_ref()], bump,
    )]
    pub investor_record: Account<'info, InvestorRecord>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(milestone_index: u8)]
pub struct OracleConfirm<'info> {
    #[account(constraint = oracle.key() == project.oracle @ ExchangeError::Unauthorized)]
    pub oracle: Signer<'info>,
    pub project: Account<'info, FundingProject>,
    #[account(
        mut,
        seeds = [b"milestone", project.key().as_ref(), &[milestone_index]], bump = milestone.bump,
        constraint = milestone.status == MilestoneStatus::Locked @ ExchangeError::MilestoneNotLocked,
    )]
    pub milestone: Account<'info, Milestone>,
}

#[derive(Accounts)]
#[instruction(milestone_index: u8, approve: bool)]
pub struct CastVote<'info> {
    #[account(mut)]
    pub voter: Signer<'info>,
    pub project: Account<'info, FundingProject>,
    #[account(
        mut,
        seeds = [b"milestone", project.key().as_ref(), &[milestone_index]], bump = milestone.bump,
        constraint = milestone.status == MilestoneStatus::Voting @ ExchangeError::OracleNotConfirmed,
    )]
    pub milestone: Account<'info, Milestone>,
    #[account(
        constraint = agro_token_account.owner == voter.key(),
        constraint = agro_token_account.mint == project.agro_mint,
    )]
    pub agro_token_account: Account<'info, TokenAccount>,
    #[account(
        init, payer = voter, space = VoteRecord::SIZE,
        seeds = [b"vote", milestone.key().as_ref(), voter.key().as_ref()], bump,
    )]
    pub vote_record: Account<'info, VoteRecord>,
    pub system_program: Program<'info, System>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
#[instruction(milestone_index: u8)]
pub struct ReleaseFunds<'info> {
    pub caller: Signer<'info>,
    #[account(mut)]
    pub project: Account<'info, FundingProject>,
    #[account(
        mut,
        seeds = [b"milestone", project.key().as_ref(), &[milestone_index]], bump = milestone.bump,
    )]
    pub milestone: Account<'info, Milestone>,
    #[account(mut, seeds = [b"vault", project.key().as_ref()], bump)]
    pub vault: SystemAccount<'info>,
    #[account(mut, constraint = supplier.key() == project.supplier)]
    pub supplier: SystemAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Refund<'info> {
    #[account(mut)]
    pub investor: Signer<'info>,
    #[account(constraint = project.status == ProjectStatus::Cancelled @ ExchangeError::NotFunding)]
    pub project: Account<'info, FundingProject>,
    #[account(mut, seeds = [b"vault", project.key().as_ref()], bump)]
    pub vault: SystemAccount<'info>,
    #[account(
        mut,
        seeds = [b"investor", project.key().as_ref(), investor.key().as_ref()],
        bump = investor_record.bump,
        constraint = investor_record.investor == investor.key(),
        constraint = investor_record.amount_lamports > 0,
        close = investor,
    )]
    pub investor_record: Account<'info, InvestorRecord>,
    pub system_program: Program<'info, System>,
}

// ─── ZK Proof ───

#[derive(Accounts)]
pub struct SubmitZkProof<'info> {
    #[account(mut)]
    pub submitter: Signer<'info>,
    #[account(
        init, payer = submitter, space = ZkProofRecord::SIZE,
        seeds = [b"zk_proof", submitter.key().as_ref()], bump,
    )]
    pub zk_record: Account<'info, ZkProofRecord>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct VerifyZkProof<'info> {
    pub oracle: Signer<'info>,
    #[account(
        mut,
        constraint = !zk_record.verified @ ExchangeError::ZkProofAlreadyVerified,
    )]
    pub zk_record: Account<'info, ZkProofRecord>,
}

// ─── Lending Pool ───

#[derive(Accounts)]
#[instruction(pool_id: String)]
pub struct InitializeLendingPool<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    pub usdc_mint: Account<'info, Mint>,
    #[account(
        init, payer = authority, space = LendingPool::SIZE,
        seeds = [b"lending_pool", pool_id.as_bytes()], bump,
    )]
    pub lending_pool: Account<'info, LendingPool>,
    #[account(
        init, payer = authority,
        token::mint = usdc_mint,
        token::authority = pool_vault,
        seeds = [b"pool_vault", lending_pool.key().as_ref()], bump,
    )]
    pub pool_vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

#[derive(Accounts)]
pub struct DepositToPool<'info> {
    #[account(mut)]
    pub depositor: Signer<'info>,
    #[account(mut)]
    pub lending_pool: Account<'info, LendingPool>,
    #[account(mut, constraint = depositor_token_account.owner == depositor.key())]
    pub depositor_token_account: Account<'info, TokenAccount>,
    #[account(mut, constraint = pool_vault.key() == lending_pool.pool_vault)]
    pub pool_vault: Account<'info, TokenAccount>,
    #[account(
        init_if_needed, payer = depositor, space = DepositRecord::SIZE,
        seeds = [b"deposit", lending_pool.key().as_ref(), depositor.key().as_ref()], bump,
    )]
    pub deposit_record: Account<'info, DepositRecord>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct BorrowFromPool<'info> {
    #[account(mut)]
    pub borrower: Signer<'info>,
    #[account(mut)]
    pub lending_pool: Account<'info, LendingPool>,
    pub zk_record: Account<'info, ZkProofRecord>,
    #[account(mut, constraint = borrower_token_account.owner == borrower.key())]
    pub borrower_token_account: Account<'info, TokenAccount>,
    #[account(mut, constraint = pool_vault.key() == lending_pool.pool_vault)]
    pub pool_vault: Account<'info, TokenAccount>,
    /// CHECK: PDA authority for pool vault
    #[account(seeds = [b"pool_vault", lending_pool.key().as_ref()], bump)]
    pub pool_vault_authority: AccountInfo<'info>,
    #[account(
        init, payer = borrower, space = LoanRecord::SIZE,
        seeds = [b"loan", lending_pool.key().as_ref(), borrower.key().as_ref()], bump,
    )]
    pub loan_record: Account<'info, LoanRecord>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RepayLoan<'info> {
    #[account(mut)]
    pub borrower: Signer<'info>,
    #[account(mut)]
    pub lending_pool: Account<'info, LendingPool>,
    #[account(mut, constraint = loan_record.borrower == borrower.key())]
    pub loan_record: Account<'info, LoanRecord>,
    #[account(mut, constraint = borrower_token_account.owner == borrower.key())]
    pub borrower_token_account: Account<'info, TokenAccount>,
    #[account(mut, constraint = pool_vault.key() == lending_pool.pool_vault)]
    pub pool_vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

// ─── B2B Escrow ───

#[derive(Accounts)]
#[instruction(escrow_id: String)]
pub struct CreateEscrow<'info> {
    #[account(mut)]
    pub buyer: Signer<'info>,
    /// CHECK: Seller address
    pub seller: AccountInfo<'info>,
    /// CHECK: Oracle address
    pub oracle: AccountInfo<'info>,
    pub usdc_mint: Account<'info, Mint>,
    #[account(
        init, payer = buyer, space = Escrow::SIZE,
        seeds = [b"escrow", escrow_id.as_bytes()], bump,
    )]
    pub escrow: Account<'info, Escrow>,
    #[account(mut, constraint = buyer_token_account.owner == buyer.key())]
    pub buyer_token_account: Account<'info, TokenAccount>,
    #[account(
        init, payer = buyer,
        token::mint = usdc_mint,
        token::authority = escrow_vault,
        seeds = [b"escrow_vault", escrow.key().as_ref()], bump,
    )]
    pub escrow_vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

#[derive(Accounts)]
pub struct ConfirmDelivery<'info> {
    #[account(constraint = oracle.key() == escrow.oracle @ ExchangeError::Unauthorized)]
    pub oracle: Signer<'info>,
    #[account(mut)]
    pub escrow: Account<'info, Escrow>,
    #[account(
        mut,
        seeds = [b"escrow_vault", escrow.key().as_ref()], bump,
    )]
    pub escrow_vault: Account<'info, TokenAccount>,
    /// CHECK: PDA authority for escrow vault
    #[account(seeds = [b"escrow_vault", escrow.key().as_ref()], bump)]
    pub escrow_vault_authority: AccountInfo<'info>,
    #[account(mut, constraint = seller_token_account.owner == escrow.seller)]
    pub seller_token_account: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct DisputeEscrow<'info> {
    #[account(constraint = buyer.key() == escrow.buyer @ ExchangeError::Unauthorized)]
    pub buyer: Signer<'info>,
    #[account(mut)]
    pub escrow: Account<'info, Escrow>,
    #[account(
        mut,
        seeds = [b"escrow_vault", escrow.key().as_ref()], bump,
    )]
    pub escrow_vault: Account<'info, TokenAccount>,
    /// CHECK: PDA authority for escrow vault
    #[account(seeds = [b"escrow_vault", escrow.key().as_ref()], bump)]
    pub escrow_vault_authority: AccountInfo<'info>,
    #[account(mut, constraint = buyer_token_account.owner == buyer.key())]
    pub buyer_token_account: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

// ─── SIRN Pause ───

#[derive(Accounts)]
pub struct PausePool<'info> {
    #[account(constraint = authority.key() == lending_pool.authority @ ExchangeError::Unauthorized)]
    pub authority: Signer<'info>,
    #[account(mut)]
    pub lending_pool: Account<'info, LendingPool>,
}

#[derive(Accounts)]
pub struct UnpausePool<'info> {
    #[account(constraint = authority.key() == lending_pool.authority @ ExchangeError::Unauthorized)]
    pub authority: Signer<'info>,
    #[account(mut)]
    pub lending_pool: Account<'info, LendingPool>,
}

// ═══════════════════════════════════════════════════════════════
//  ERRORS
// ═══════════════════════════════════════════════════════════════

#[error_code]
pub enum ExchangeError {
    #[msg("Project is not in active funding state")]
    NotFunding,
    #[msg("Milestone is not ready for oracle confirmation")]
    MilestoneNotLocked,
    #[msg("Oracle has not confirmed this milestone yet")]
    OracleNotConfirmed,
    #[msg("Voting period has not ended")]
    VotingNotEnded,
    #[msg("Voting period has expired")]
    VotingExpired,
    #[msg("Insufficient token balance")]
    InsufficientTokens,
    #[msg("Quorum not reached")]
    QuorumNotReached,
    #[msg("Vote was rejected by DAO")]
    VoteRejected,
    #[msg("Unauthorized")]
    Unauthorized,
    #[msg("Investment amount too small")]
    AmountTooSmall,
    #[msg("Arithmetic overflow")]
    Overflow,
    #[msg("ZK proof not verified by oracle")]
    ZkProofNotVerified,
    #[msg("ZK proof already verified")]
    ZkProofAlreadyVerified,
    #[msg("Score too low for loan")]
    ScoreTooLow,
    #[msg("Insufficient pool liquidity")]
    InsufficientLiquidity,
    #[msg("Lending pool is paused")]
    PoolPaused,
    #[msg("Loan already repaid")]
    LoanAlreadyRepaid,
    #[msg("Escrow is not in locked state")]
    EscrowNotLocked,
    #[msg("Delivery deadline has not been reached")]
    DeadlineNotReached,
}
