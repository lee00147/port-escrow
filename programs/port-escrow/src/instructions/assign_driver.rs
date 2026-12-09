use anchor_lang::prelude::*;

use crate::{error::EscrowError, state::*, *};

#[derive(Accounts)]
#[instruction(driver: Pubkey)]
pub struct AssignDriver<'info> {
    /// 장부에 등록된 중간업체만 서명 가능. 금고 출금 권한은 없다.
    pub broker: Signer<'info>,

    #[account(
        mut,
        has_one = broker,
        constraint = job.status == JobStatus::Deposited @ EscrowError::InvalidStatus,
    )]
    pub job: Account<'info, JobEscrow>,

    /// 배차할 기사는 기사로 가입된 지갑이어야 함
    #[account(
        seeds = [PROFILE_SEED, driver.as_ref()],
        bump = driver_profile.bump,
        constraint = driver_profile.role == Role::Driver @ EscrowError::WrongRole,
    )]
    pub driver_profile: Account<'info, UserProfile>,
}

/// 수수료 합계 (bps). 오버플로 방지를 위해 u32 로 합산
pub fn total_fee_bps(broker_fee_bps: u16, extras: &[FeeParty]) -> u32 {
    extras.iter().fold(broker_fee_bps as u32, |acc, p| acc + p.fee_bps as u32)
}

pub fn handle_assign_driver<'info>(
    ctx: Context<'info, AssignDriver<'info>>,
    driver: Pubkey,
    broker_fee_bps: u16,
    extra_parties: Vec<FeeParty>,
) -> Result<()> {
    let broker = ctx.accounts.broker.key();
    require_keys_neq!(driver, Pubkey::default(), EscrowError::InvalidDriver);
    // 중간업체가 자기 자신을 기사로 배정해 운임 전액을 가져가는 것을 차단
    require_keys_neq!(driver, broker, EscrowError::InvalidDriver);

    require!(extra_parties.len() <= MAX_EXTRA_PARTIES as usize, EscrowError::TooManyParties);
    // 몇 곳이 끼든 수수료 합계는 10% 이하
    require!(
        total_fee_bps(broker_fee_bps, &extra_parties) <= MAX_TOTAL_FEE_BPS as u32,
        EscrowError::FeeTooHigh
    );

    // 추가 중간 단계: 중복·기사·배차 중간업체 불가, 중간업체로 가입된 지갑만
    require!(ctx.remaining_accounts.len() == extra_parties.len(), EscrowError::PartyAccountMismatch);
    for (i, party) in extra_parties.iter().enumerate() {
        let w = party.wallet;
        require!(w != Pubkey::default() && w != driver && w != broker, EscrowError::InvalidParty);
        require!(extra_parties[..i].iter().all(|p| p.wallet != w), EscrowError::InvalidParty);

        let info = &ctx.remaining_accounts[i];
        let (expected, _) = Pubkey::find_program_address(&[PROFILE_SEED, w.as_ref()], ctx.program_id);
        require_keys_eq!(info.key(), expected, EscrowError::InvalidParty);
        let profile = Account::<UserProfile>::try_from(info).map_err(|_| EscrowError::InvalidParty)?;
        require!(profile.role == Role::Broker, EscrowError::WrongRole);
    }

    let job = &mut ctx.accounts.job;
    job.driver = driver;
    job.broker_fee_bps = broker_fee_bps;
    job.extra_parties = extra_parties;
    job.status = JobStatus::Assigned;
    msg!(
        "job {} assigned, fee total {} bps ({} parties)",
        job.job_id,
        total_fee_bps(job.broker_fee_bps, &job.extra_parties),
        1 + job.extra_parties.len()
    );
    Ok(())
}
