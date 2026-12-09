use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::{get_associated_token_address, AssociatedToken},
    token::{self, CloseAccount, Mint, Token, TokenAccount, TransferChecked},
};

use crate::{error::EscrowError, state::*, *};

#[derive(Accounts)]
pub struct CompleteAndSettle<'info> {
    /// 장부에 등록된 기사만 서명 가능
    #[account(mut)]
    pub driver: Signer<'info>,

    pub mint: Account<'info, Mint>,

    #[account(
        mut,
        has_one = driver,
        has_one = mint,
        has_one = broker,
        has_one = client,
        constraint = job.status == JobStatus::Assigned @ EscrowError::InvalidStatus,
    )]
    pub job: Account<'info, JobEscrow>,

    /// CHECK: job.broker 와 일치하는지 has_one 으로 검증됨 (수수료 수령 지갑)
    pub broker: UncheckedAccount<'info>,

    /// CHECK: job.client 와 일치하는지 has_one 으로 검증됨 (금고 렌트 반환처)
    #[account(mut)]
    pub client: UncheckedAccount<'info>,

    #[account(
        mut,
        seeds = [VAULT_SEED, job.key().as_ref()],
        bump = job.vault_bump,
    )]
    pub vault: Account<'info, TokenAccount>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = broker,
    )]
    pub broker_token: Account<'info, TokenAccount>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = driver,
    )]
    pub driver_token: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
}

/// (broker_amount, driver_amount) — 순수 함수로 분리해 테스트 가능
pub fn split_amounts(total_amount: u64, broker_fee_bps: u16) -> Result<(u64, u64)> {
    let (fees, driver) = split_all(total_amount, &[broker_fee_bps])?;
    Ok((fees[0], driver))
}

/// 각 중간 단계 수수료 금액들과 기사 몫. 내림 처리로 남는 단위는 기사에게
pub fn split_all(total_amount: u64, fee_bps: &[u16]) -> Result<(Vec<u64>, u64)> {
    let mut fees = Vec::with_capacity(fee_bps.len());
    let mut driver = total_amount;
    for bps in fee_bps {
        let fee = (total_amount as u128)
            .checked_mul(*bps as u128)
            .ok_or(EscrowError::MathOverflow)?
            / BPS_DENOMINATOR as u128;
        let fee = u64::try_from(fee).map_err(|_| EscrowError::MathOverflow)?;
        driver = driver.checked_sub(fee).ok_or(EscrowError::MathOverflow)?;
        fees.push(fee);
    }
    Ok((fees, driver))
}

pub fn handle_complete_and_settle<'info>(ctx: Context<'info, CompleteAndSettle<'info>>, secret: String) -> Result<()> {
    require!(secret.len() <= MAX_SECRET_LEN, EscrowError::InvalidSecret);
    let digest = solana_sha256_hasher::hash(secret.as_bytes()).to_bytes();
    require!(digest == ctx.accounts.job.secret_hash, EscrowError::InvalidSecret);

    let job = &ctx.accounts.job;
    let vault_balance = ctx.accounts.vault.amount;
    require!(vault_balance >= job.total_amount, EscrowError::VaultUnderfunded);

    // 수수료 순서: [배차 중간업체, 추가 단계들...]
    let parties = job.extra_parties.clone();
    let mut bps = vec![job.broker_fee_bps];
    bps.extend(parties.iter().map(|p| p.fee_bps));
    let (fees, driver_amount) = split_all(job.total_amount, &bps)?;
    let broker_amount = fees[0];
    // 금고에 예치금 외 잔여분이 있으면 기사에게 귀속 (금고를 닫기 위해 0으로 비움)
    let driver_amount = driver_amount
        .checked_add(vault_balance - job.total_amount)
        .ok_or(EscrowError::MathOverflow)?;

    // 추가 단계 수령 계좌: 각 지갑의 ATA 여야 함 (순서 일치)
    require!(ctx.remaining_accounts.len() == parties.len(), EscrowError::PartyAccountMismatch);
    let mint_key = ctx.accounts.mint.key();
    for (i, p) in parties.iter().enumerate() {
        let info = &ctx.remaining_accounts[i];
        require_keys_eq!(info.key(), get_associated_token_address(&p.wallet, &mint_key), EscrowError::PartyAccountMismatch);
        require!(info.is_writable, EscrowError::PartyAccountMismatch);
    }

    let client_key = job.client;
    let job_id_bytes = job.job_id.to_le_bytes();
    let seeds: &[&[u8]] = &[JOB_SEED, client_key.as_ref(), &job_id_bytes, &[job.bump]];
    let signer = &[seeds];
    let decimals = ctx.accounts.mint.decimals;

    let pay = |to: AccountInfo<'info>, amount: u64| -> Result<()> {
        if amount == 0 {
            return Ok(());
        }
        token::transfer_checked(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.vault.to_account_info(),
                    mint: ctx.accounts.mint.to_account_info(),
                    to,
                    authority: ctx.accounts.job.to_account_info(),
                },
                signer,
            ),
            amount,
            decimals,
        )
    };

    pay(ctx.accounts.broker_token.to_account_info(), broker_amount)?;
    for (i, fee) in fees.iter().enumerate().skip(1) {
        pay(ctx.remaining_accounts[i - 1].clone(), *fee)?;
    }
    pay(ctx.accounts.driver_token.to_account_info(), driver_amount)?;

    token::close_account(CpiContext::new_with_signer(
        ctx.accounts.token_program.key(),
        CloseAccount {
            account: ctx.accounts.vault.to_account_info(),
            destination: ctx.accounts.client.to_account_info(),
            authority: ctx.accounts.job.to_account_info(),
        },
        signer,
    ))?;

    let other_fees: u64 = fees.iter().skip(1).sum();
    let job = &mut ctx.accounts.job;
    job.status = JobStatus::Settled;
    job.settled_at = Clock::get()?.unix_timestamp;

    emit!(JobSettled {
        job: job.key(),
        broker: job.broker,
        driver: job.driver,
        broker_amount,
        other_fees,
        driver_amount,
    });
    msg!(
        "job {} settled: broker {} / others {} / driver {}",
        job.job_id,
        broker_amount,
        other_fees,
        driver_amount
    );
    Ok(())
}

#[event]
pub struct JobSettled {
    pub job: Pubkey,
    pub broker: Pubkey,
    pub driver: Pubkey,
    pub broker_amount: u64,
    /// 추가 중간 단계 수수료 합계
    pub other_fees: u64,
    pub driver_amount: u64,
}

#[cfg(test)]
mod tests {
    use super::{split_all, split_amounts};

    #[test]
    fn split_math() {
        assert_eq!(split_amounts(1_000_000, 1000).unwrap(), (100_000, 900_000));
        assert_eq!(split_amounts(1_000_000, 0).unwrap(), (0, 1_000_000));
        assert_eq!(split_amounts(1_000_000, 1500).unwrap(), (150_000, 850_000));
        // 내림 처리: 잔여 단위는 기사에게
        assert_eq!(split_amounts(999, 1000).unwrap(), (99, 900));
        assert_eq!(split_amounts(u64::MAX, 1500).unwrap().0, (u64::MAX as u128 * 1500 / 10_000) as u64);
        // 여러 중간 단계: 500 운임, 6% + 4% → 30 + 20, 기사 450
        assert_eq!(split_all(500, &[600, 400]).unwrap(), (vec![30, 20], 450));
        assert_eq!(split_all(1_000, &[1000, 500, 500]).unwrap(), (vec![100, 50, 50], 800));
    }
}
