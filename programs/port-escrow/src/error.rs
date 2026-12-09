use anchor_lang::prelude::*;

#[error_code]
pub enum EscrowError {
    #[msg("운임은 0보다 커야 합니다")]
    InvalidAmount,
    #[msg("중간업체 주소가 올바르지 않습니다")]
    InvalidBroker,
    #[msg("기사 주소가 올바르지 않습니다 (기본값 또는 중간업체 본인 지갑 불가)")]
    InvalidDriver,
    #[msg("운송 구간 텍스트가 너무 깁니다")]
    RouteTooLong,
    #[msg("중간 단계 수수료 합계는 최대 10%(1000 bps)입니다")]
    FeeTooHigh,
    #[msg("현재 일감 상태에서는 수행할 수 없는 작업입니다")]
    InvalidStatus,
    #[msg("도착 인증 비밀값이 일치하지 않습니다")]
    InvalidSecret,
    #[msg("금고 잔액이 예치 운임보다 적습니다")]
    VaultUnderfunded,
    #[msg("산술 오버플로우")]
    MathOverflow,
    #[msg("이름은 1~48바이트로 입력하세요")]
    InvalidName,
    #[msg("소속은 최대 64바이트입니다")]
    InvalidOrg,
    #[msg("해당 지갑의 가입 역할이 일치하지 않습니다")]
    WrongRole,
    #[msg("추가 중간 단계는 최대 2곳입니다")]
    TooManyParties,
    #[msg("추가 중간 단계 지갑이 올바르지 않습니다 (중복·기사·배차 중간업체 불가, 중간업체로 가입 필요)")]
    InvalidParty,
    #[msg("정산 계좌 목록이 일감의 중간 단계와 일치하지 않습니다")]
    PartyAccountMismatch,
}
