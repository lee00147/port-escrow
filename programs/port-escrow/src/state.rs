use anchor_lang::prelude::*;

use crate::{MAX_EXTRA_PARTIES, MAX_NAME_LEN, MAX_ORG_LEN, MAX_ROUTE_LEN};

/// 추가 중간 단계의 종류 (배차 중간업체 외)
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum PartyKind {
    /// 일감 소개 (주선·알선)
    Referral,
    /// 번호판 (지입사)
    Plate,
    /// 다른 운송사
    Carrier,
}

/// 배정 때 공개·확정되는 추가 중간 단계와 수수료
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub struct FeeParty {
    pub wallet: Pubkey,
    pub kind: PartyKind,
    pub fee_bps: u16,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum JobStatus {
    /// 예치됨 (배차 전, 원청 취소 가능)
    Deposited,
    /// 배차완료 (기사·수수료 잠금)
    Assigned,
    /// 정산완료
    Settled,
    /// 취소됨 (원청 환불 완료)
    Cancelled,
}

/// 일감별 에스크로 장부 (PDA: ["job", client, job_id_le])
#[account]
#[derive(InitSpace)]
pub struct JobEscrow {
    pub job_id: u64,
    pub client: Pubkey,
    pub broker: Pubkey,
    /// 배차 전에는 Pubkey::default()
    pub driver: Pubkey,
    pub mint: Pubkey,
    pub total_amount: u64,
    /// 배차 중간업체 수수료
    pub broker_fee_bps: u16,
    /// 추가 중간 단계 (일감 소개·번호판 등). 배정 때 한 번에 확정
    #[max_len(MAX_EXTRA_PARTIES)]
    pub extra_parties: Vec<FeeParty>,
    /// sha256(secret)
    pub secret_hash: [u8; 32],
    pub status: JobStatus,
    /// 운송 구간 (예: "부산신항 3부두 → 웅동 배후단지 물류창고")
    #[max_len(MAX_ROUTE_LEN)]
    pub route: String,
    pub created_at: i64,
    pub settled_at: i64,
    pub bump: u8,
    pub vault_bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum Role {
    /// 원청 (물류사)
    Client,
    /// 중간업체 (주선사·지입사·운송사)
    Broker,
    /// 기사
    Driver,
}

/// 지갑별 회원 프로필 (PDA: ["profile", wallet]). 지갑 1개 = 역할 1개.
/// 온체인에 공개되므로 연락처 등 민감정보는 저장하지 않는다.
#[account]
#[derive(InitSpace)]
pub struct UserProfile {
    pub wallet: Pubkey,
    pub role: Role,
    #[max_len(MAX_NAME_LEN)]
    pub name: String,
    #[max_len(MAX_ORG_LEN)]
    pub org: String,
    pub created_at: i64,
    pub bump: u8,
}
