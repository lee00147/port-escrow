use anchor_lang::prelude::*;
use anchor_spl::token::{self, CloseAccount, Mint, Token, TokenAccount, TransferChecked};

use crate::{error::EscrowError, state::*, *};

#[derive(Accounts)]
pub struct CancelJob<'info> {
    #[account(mut)]
    pub client: Signer<'info>,

    pub mint: Account<'info, Mint>,

    #[account(
        mut,
        has_one = client,
        has_one = mint,
        constraint = job.status == JobStatus::Deposited @ EscrowError::InvalidStatus,
    )]
    pub job: Account<'info, JobEscrow>,

    #[account(
        mut,
        seeds = [VAULT_SEED, job.key().as_ref()],
        bump = job.vault_bump,
    )]
    pub vault: Account<'info, TokenAccount>,

    #[account(
        mut,
        token::mint = mint,
        token::authority = client,
    )]
    pub client_token: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

pub fn handle_cancel_job(ctx: Context<CancelJob>) -> Result<()> {
    let job = &ctx.accounts.job;
    let client_key = job.client;
    let job_id_bytes = job.job_id.to_le_bytes();
    let seeds: &[&[u8]] = &[JOB_SEED, client_key.as_ref(), &job_id_bytes, &[job.bump]];
    let signer = &[seeds];

    // 금고 전액(예치금 + 혹시 모를 추가 입금분) 환불
    let refund = ctx.accounts.vault.amount;
    if refund > 0 {
        token::transfer_checked(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.vault.to_account_info(),
                    mint: ctx.accounts.mint.to_account_info(),
                    to: ctx.accounts.client_token.to_account_info(),
                    authority: ctx.accounts.job.to_account_info(),
                },
                signer,
            ),
            refund,
            ctx.accounts.mint.decimals,
        )?;
    }

    // 빈 금고 계좌를 닫아 렌트(SOL)를 원청에게 반환
    token::close_account(CpiContext::new_with_signer(
        ctx.accounts.token_program.key(),
        CloseAccount {
            account: ctx.accounts.vault.to_account_info(),
            destination: ctx.accounts.client.to_account_info(),
            authority: ctx.accounts.job.to_account_info(),
        },
        signer,
    ))?;

    let job = &mut ctx.accounts.job;
    job.status = JobStatus::Cancelled;
    job.settled_at = Clock::get()?.unix_timestamp;
    msg!("job {} cancelled, refunded {}", job.job_id, refund);
    Ok(())
}
