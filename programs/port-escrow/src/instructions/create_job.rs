use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

use crate::{error::EscrowError, state::*, *};

#[derive(Accounts)]
#[instruction(job_id: u64, total_amount: u64, broker: Pubkey)]
pub struct CreateJob<'info> {
    #[account(mut)]
    pub client: Signer<'info>,

    pub mint: Account<'info, Mint>,

    /// 원청으로 가입된 지갑만 일감 등록 가능
    #[account(
        seeds = [PROFILE_SEED, client.key().as_ref()],
        bump = client_profile.bump,
        constraint = client_profile.role == Role::Client @ EscrowError::WrongRole,
    )]
    pub client_profile: Account<'info, UserProfile>,

    /// 지정한 중간업체는 중간업체로 가입된 지갑이어야 함
    #[account(
        seeds = [PROFILE_SEED, broker.as_ref()],
        bump = broker_profile.bump,
        constraint = broker_profile.role == Role::Broker @ EscrowError::WrongRole,
    )]
    pub broker_profile: Account<'info, UserProfile>,

    #[account(
        init,
        payer = client,
        space = 8 + JobEscrow::INIT_SPACE,
        seeds = [JOB_SEED, client.key().as_ref(), &job_id.to_le_bytes()],
        bump
    )]
    pub job: Account<'info, JobEscrow>,

    /// 금고: 일감 PDA가 authority인 토큰 계좌 (PDA: ["vault", job])
    #[account(
        init,
        payer = client,
        seeds = [VAULT_SEED, job.key().as_ref()],
        bump,
        token::mint = mint,
        token::authority = job,
    )]
    pub vault: Account<'info, TokenAccount>,

    #[account(
        mut,
        token::mint = mint,
        token::authority = client,
    )]
    pub client_token: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_job(
    ctx: Context<CreateJob>,
    job_id: u64,
    total_amount: u64,
    broker: Pubkey,
    secret_hash: [u8; 32],
    route: String,
) -> Result<()> {
    require!(total_amount > 0, EscrowError::InvalidAmount);
    require_keys_neq!(broker, Pubkey::default(), EscrowError::InvalidBroker);
    require!(route.len() <= MAX_ROUTE_LEN, EscrowError::RouteTooLong);

    token::transfer_checked(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            TransferChecked {
                from: ctx.accounts.client_token.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
                authority: ctx.accounts.client.to_account_info(),
            },
        ),
        total_amount,
        ctx.accounts.mint.decimals,
    )?;

    let job = &mut ctx.accounts.job;
    job.job_id = job_id;
    job.client = ctx.accounts.client.key();
    job.broker = broker;
    job.driver = Pubkey::default();
    job.mint = ctx.accounts.mint.key();
    job.total_amount = total_amount;
    job.broker_fee_bps = 0;
    job.extra_parties = Vec::new();
    job.secret_hash = secret_hash;
    job.status = JobStatus::Deposited;
    job.route = route;
    job.created_at = Clock::get()?.unix_timestamp;
    job.settled_at = 0;
    job.bump = ctx.bumps.job;
    job.vault_bump = ctx.bumps.vault;

    msg!("job {} deposited: {}", job_id, total_amount);
    Ok(())
}
