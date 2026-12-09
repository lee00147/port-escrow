use anchor_lang::prelude::*;

#[constant]
pub const JOB_SEED: &[u8] = b"job";
#[constant]
pub const VAULT_SEED: &[u8] = b"vault";
#[constant]
pub const TEST_MINT_SEED: &[u8] = b"test-usdc";
#[constant]
pub const PROFILE_SEED: &[u8] = b"profile";

/// 중간 단계 수수료 "합계" 상한: 10% (basis points).
/// 배차 중간업체 + 일감 소개 + 번호판(지입) 등 몇 곳이 끼든 모두 합쳐 10% 이하. 기사 몫은 최소 90%.
#[constant]
pub const MAX_TOTAL_FEE_BPS: u16 = 1000;
/// 배차 중간업체 외에 추가로 붙을 수 있는 중간 단계 수 (일감 소개·번호판 등)
#[constant]
pub const MAX_EXTRA_PARTIES: u8 = 2;
pub const BPS_DENOMINATOR: u64 = 10_000;

/// 운송 구간 텍스트 최대 바이트 수 (UTF-8 기준, 한글 1자 = 3바이트)
pub const MAX_ROUTE_LEN: usize = 128;
/// 프로필 이름/소속 최대 바이트 수 (UTF-8)
pub const MAX_NAME_LEN: usize = 48;
pub const MAX_ORG_LEN: usize = 64;

/// QR 비밀 문자열 최대 길이
pub const MAX_SECRET_LEN: usize = 64;

/// 테스트 USDC: 소수점 6자리, 1회 발행량 1,000개
pub const TEST_MINT_DECIMALS: u8 = 6;
pub const FAUCET_AMOUNT: u64 = 1_000 * 1_000_000;
