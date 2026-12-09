//! 부산항 배후단지 화물 운임 에스크로 (Port Escrow)
//!
//! 원청(client)이 운임을 금고(Vault PDA)에 예치하고, 중간업체(broker)는 기사 배정과 수수료 설정만
//! 할 수 있다. 일감 소개·번호판(지입) 등 추가 중간 단계(최대 2곳)도 배정 때 함께 공개·확정되며,
//! 몇 곳이 끼든 수수료 합계는 10%를 넘을 수 없다. 기사(driver)가 도착 QR 비밀값을 제출하면 단일 트랜잭션 안에서
//! 모든 중간 단계 수수료와 기사 운임이 자동 분할 정산된다. 정산 뒤 추가 공제는 불가능하다.
pub mod constants;
pub mod error;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use error::*;
pub use instructions::*;
pub use state::*;

declare_id!("E2zKwWrPL8ZpYNozrg43ApK3Ev1GkhaqC7oNj4J6rwAo");

#[program]
pub mod port_escrow {
    use super::*;

    /// 원청: 운임을 금고에 예치하고 일감을 등록한다.
    pub fn create_job(
        ctx: Context<CreateJob>,
        job_id: u64,
        total_amount: u64,
        broker: Pubkey,
        secret_hash: [u8; 32],
        route: String,
    ) -> Result<()> {
        instructions::create_job::handle_create_job(ctx, job_id, total_amount, broker, secret_hash, route)
    }

    /// 원청: 배차 전(Deposited)에만 전액 환불받고 취소한다.
    pub fn cancel_job(ctx: Context<CancelJob>) -> Result<()> {
        instructions::cancel_job::handle_cancel_job(ctx)
    }

    /// 중간업체: 기사 지갑, 자기 수수료, 추가 중간 단계(최대 2곳)를 1회 확정한다.
    /// remaining_accounts: 추가 중간 단계 지갑들의 프로필 PDA (extra_parties 순서대로)
    pub fn assign_driver<'info>(
        ctx: Context<'info, AssignDriver<'info>>,
        driver: Pubkey,
        broker_fee_bps: u16,
        extra_parties: Vec<FeeParty>,
    ) -> Result<()> {
        instructions::assign_driver::handle_assign_driver(ctx, driver, broker_fee_bps, extra_parties)
    }

    /// 기사: 도착 QR의 비밀값으로 인증하고 즉시 분할 정산받는다.
    /// remaining_accounts: 추가 중간 단계 지갑들의 토큰 계좌(ATA, 쓰기 가능, extra_parties 순서대로)
    pub fn complete_and_settle<'info>(ctx: Context<'info, CompleteAndSettle<'info>>, secret: String) -> Result<()> {
        instructions::complete_and_settle::handle_complete_and_settle(ctx, secret)
    }

    /// 회원가입: 지갑에 역할(원청/중간업체/기사)과 이름·소속을 등록한다. (지갑당 1회)
    pub fn register_profile(
        ctx: Context<RegisterProfile>,
        role: Role,
        name: String,
        org: String,
    ) -> Result<()> {
        instructions::register_profile::handle_register_profile(ctx, role, name, org)
    }

    /// [Devnet 전용 헬퍼] 테스트용 가상 USDC 민트(PDA)를 1회 생성한다.
    pub fn init_test_mint(ctx: Context<InitTestMint>) -> Result<()> {
        instructions::faucet::handle_init_test_mint(ctx)
    }

    /// [Devnet 전용 헬퍼] 호출자에게 테스트용 USDC 1,000개를 발행한다.
    pub fn faucet(ctx: Context<Faucet>) -> Result<()> {
        instructions::faucet::handle_faucet(ctx)
    }
}
