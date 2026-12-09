//! LiteSVM 통합 테스트: 실제 빌드된 .so 를 로드해 전체 워크플로우를 검증한다.
use {
    anchor_lang::{
        prelude::Pubkey, solana_program::instruction::Instruction, system_program,
        AccountDeserialize, InstructionData, ToAccountMetas,
    },
    anchor_spl::{
        associated_token::{
            get_associated_token_address,
            spl_associated_token_account::instruction::create_associated_token_account_idempotent,
            ID as ATA_PROGRAM_ID,
        },
        token::{TokenAccount, ID as TOKEN_PROGRAM_ID},
    },
    litesvm::LiteSVM,
    port_escrow::{state::JobEscrow, FeeParty, JobStatus, PartyKind, Role},
    solana_keypair::Keypair,
    solana_message::{Message, VersionedMessage},
    solana_signer::Signer,
    solana_transaction::versioned::VersionedTransaction,
};

const USDC: u64 = 1_000_000;

struct Env {
    svm: LiteSVM,
    client: Keypair,
    broker: Keypair,
    driver: Keypair,
    mint: Pubkey,
}

fn send(svm: &mut LiteSVM, ixs: &[Instruction], signers: &[&Keypair]) -> Result<(), String> {
    let payer = signers[0].pubkey();
    let msg = Message::new_with_blockhash(ixs, Some(&payer), &svm.latest_blockhash());
    let tx = VersionedTransaction::try_new(VersionedMessage::Legacy(msg), signers).unwrap();
    let res = svm.send_transaction(tx).map(|_| ()).map_err(|e| format!("{:?}", e.meta.logs));
    svm.expire_blockhash();
    res
}

fn ata_ix(payer: &Pubkey, owner: &Pubkey, mint: &Pubkey) -> Instruction {
    create_associated_token_account_idempotent(payer, owner, mint, &TOKEN_PROGRAM_ID)
}

fn balance(svm: &LiteSVM, owner: &Pubkey, mint: &Pubkey) -> u64 {
    let ata = get_associated_token_address(owner, mint);
    match svm.get_account(&ata) {
        Some(acc) => TokenAccount::try_deserialize(&mut acc.data.as_slice()).unwrap().amount,
        None => 0,
    }
}

fn job_pda(client: &Pubkey, job_id: u64) -> Pubkey {
    Pubkey::find_program_address(
        &[port_escrow::JOB_SEED, client.as_ref(), &job_id.to_le_bytes()],
        &port_escrow::id(),
    )
    .0
}

fn vault_pda(job: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[port_escrow::VAULT_SEED, job.as_ref()], &port_escrow::id()).0
}

fn fetch_job(svm: &LiteSVM, job: &Pubkey) -> JobEscrow {
    let acc = svm.get_account(job).unwrap();
    JobEscrow::try_deserialize(&mut acc.data.as_slice()).unwrap()
}

fn profile_pda(wallet: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[port_escrow::PROFILE_SEED, wallet.as_ref()], &port_escrow::id()).0
}

fn register(svm: &mut LiteSVM, kp: &Keypair, role: Role, name: &str) -> Result<(), String> {
    let ix = Instruction::new_with_bytes(
        port_escrow::id(),
        &port_escrow::instruction::RegisterProfile { role, name: name.to_string(), org: "부산".to_string() }.data(),
        port_escrow::accounts::RegisterProfile {
            wallet: kp.pubkey(),
            profile: profile_pda(&kp.pubkey()),
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    );
    send(svm, &[ix], &[kp])
}

fn sha256(s: &str) -> [u8; 32] {
    solana_sha256_hasher::hash(s.as_bytes()).to_bytes()
}

fn setup() -> Env {
    let mut svm = LiteSVM::new();
    let mut clock: anchor_lang::prelude::Clock = svm.get_sysvar();
    clock.unix_timestamp = 1_765_000_000;
    svm.set_sysvar(&clock);
    let bytes = include_bytes!(concat!(env!("CARGO_TARGET_TMPDIR"), "/../deploy/port_escrow.so"));
    svm.add_program(port_escrow::id(), bytes).unwrap();
    let (client, broker, driver) = (Keypair::new(), Keypair::new(), Keypair::new());
    for k in [&client, &broker, &driver] {
        svm.airdrop(&k.pubkey(), 10_000_000_000).unwrap();
    }
    let mint = Pubkey::find_program_address(&[port_escrow::TEST_MINT_SEED], &port_escrow::id()).0;

    // 테스트 민트 생성 + 원청에게 faucet 1,000 USDC
    let init = Instruction::new_with_bytes(
        port_escrow::id(),
        &port_escrow::instruction::InitTestMint {}.data(),
        port_escrow::accounts::InitTestMint {
            payer: client.pubkey(),
            mint,
            token_program: TOKEN_PROGRAM_ID,
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    );
    send(&mut svm, &[init], &[&client]).unwrap();
    register(&mut svm, &client, Role::Client, "부산글로벌물류").unwrap();
    register(&mut svm, &broker, Role::Broker, "신항주선").unwrap();
    register(&mut svm, &driver, Role::Driver, "김기사").unwrap();
    let mut env = Env { svm, client, broker, driver, mint };
    faucet(&mut env, 0);
    assert_eq!(balance(&env.svm, &env.client.pubkey(), &env.mint), 1_000 * USDC);
    env
}

fn faucet(env: &mut Env, who: usize) {
    let kp = [&env.client, &env.broker, &env.driver][who];
    let ix = Instruction::new_with_bytes(
        port_escrow::id(),
        &port_escrow::instruction::Faucet {}.data(),
        port_escrow::accounts::Faucet {
            user: kp.pubkey(),
            mint: env.mint,
            user_token: get_associated_token_address(&kp.pubkey(), &env.mint),
            token_program: TOKEN_PROGRAM_ID,
            associated_token_program: ATA_PROGRAM_ID,
        }
        .to_account_metas(None),
    );
    let ata = ata_ix(&kp.pubkey(), &kp.pubkey(), &env.mint);
    send(&mut env.svm, &[ata, ix], &[kp]).unwrap();
}

fn create_job(env: &mut Env, job_id: u64, amount: u64, secret: &str) -> Result<Pubkey, String> {
    let broker = env.broker.pubkey();
    create_job_with_broker(env, job_id, amount, secret, broker)
}

fn create_job_with_broker(env: &mut Env, job_id: u64, amount: u64, secret: &str, broker: Pubkey) -> Result<Pubkey, String> {
    let job = job_pda(&env.client.pubkey(), job_id);
    let ix = Instruction::new_with_bytes(
        port_escrow::id(),
        &port_escrow::instruction::CreateJob {
            job_id,
            total_amount: amount,
            broker,
            secret_hash: sha256(secret),
            route: "부산신항 3부두 → 웅동 배후단지 물류창고".to_string(),
        }
        .data(),
        port_escrow::accounts::CreateJob {
            client: env.client.pubkey(),
            mint: env.mint,
            client_profile: profile_pda(&env.client.pubkey()),
            broker_profile: profile_pda(&broker),
            job,
            vault: vault_pda(&job),
            client_token: get_associated_token_address(&env.client.pubkey(), &env.mint),
            token_program: TOKEN_PROGRAM_ID,
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    );
    send(&mut env.svm, &[ix], &[&env.client]).map(|_| job)
}

fn assign(env: &mut Env, job: Pubkey, signer: usize, driver: Pubkey, bps: u16) -> Result<(), String> {
    assign_with(env, job, signer, driver, bps, &[], None)
}

/// extras: 추가 중간 단계. profiles: remaining_accounts 로 넘길 프로필 (None 이면 extras 순서대로 자동)
fn assign_with(
    env: &mut Env,
    job: Pubkey,
    signer: usize,
    driver: Pubkey,
    bps: u16,
    extras: &[FeeParty],
    profiles: Option<Vec<Pubkey>>,
) -> Result<(), String> {
    let kp = [&env.client, &env.broker, &env.driver][signer];
    let mut metas = port_escrow::accounts::AssignDriver { broker: kp.pubkey(), job, driver_profile: profile_pda(&driver) }
        .to_account_metas(None);
    let profiles = profiles.unwrap_or_else(|| extras.iter().map(|p| profile_pda(&p.wallet)).collect());
    metas.extend(profiles.into_iter().map(|k| anchor_lang::solana_program::instruction::AccountMeta::new_readonly(k, false)));
    let ix = Instruction::new_with_bytes(
        port_escrow::id(),
        &port_escrow::instruction::AssignDriver { driver, broker_fee_bps: bps, extra_parties: extras.to_vec() }.data(),
        metas,
    );
    send(&mut env.svm, &[ix], &[kp])
}

fn cancel(env: &mut Env, job: Pubkey) -> Result<(), String> {
    let ix = Instruction::new_with_bytes(
        port_escrow::id(),
        &port_escrow::instruction::CancelJob {}.data(),
        port_escrow::accounts::CancelJob {
            client: env.client.pubkey(),
            mint: env.mint,
            job,
            vault: vault_pda(&job),
            client_token: get_associated_token_address(&env.client.pubkey(), &env.mint),
            token_program: TOKEN_PROGRAM_ID,
        }
        .to_account_metas(None),
    );
    send(&mut env.svm, &[ix], &[&env.client])
}

fn settle(env: &mut Env, job: Pubkey, signer: usize, secret: &str) -> Result<(), String> {
    settle_with(env, job, signer, secret, &[])
}

/// extra_wallets: remaining_accounts 로 넘길 추가 중간 단계 지갑 (ATA 로 변환)
fn settle_with(env: &mut Env, job: Pubkey, signer: usize, secret: &str, extra_wallets: &[Pubkey]) -> Result<(), String> {
    let kp = [&env.client, &env.broker, &env.driver][signer];
    let broker = env.broker.pubkey();
    let mut metas = port_escrow::accounts::CompleteAndSettle {
        driver: kp.pubkey(),
        mint: env.mint,
        job,
        broker,
        client: env.client.pubkey(),
        vault: vault_pda(&job),
        broker_token: get_associated_token_address(&broker, &env.mint),
        driver_token: get_associated_token_address(&kp.pubkey(), &env.mint),
        token_program: TOKEN_PROGRAM_ID,
        associated_token_program: ATA_PROGRAM_ID,
    }
    .to_account_metas(None);
    metas.extend(extra_wallets.iter().map(|w| {
        anchor_lang::solana_program::instruction::AccountMeta::new(get_associated_token_address(w, &env.mint), false)
    }));
    let ix = Instruction::new_with_bytes(
        port_escrow::id(),
        &port_escrow::instruction::CompleteAndSettle { secret: secret.to_string() }.data(),
        metas,
    );
    // 프론트엔드와 동일하게: 수령 ATA 를 멱등 생성 후 정산
    let mut ixs = vec![ata_ix(&kp.pubkey(), &broker, &env.mint), ata_ix(&kp.pubkey(), &kp.pubkey(), &env.mint)];
    ixs.extend(extra_wallets.iter().map(|w| ata_ix(&kp.pubkey(), w, &env.mint)));
    ixs.push(ix);
    send(&mut env.svm, &ixs, &[kp])
}

#[test]
fn full_flow_split_settlement() {
    let mut env = setup();
    let secret = "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6";
    let job = create_job(&mut env, 1, 500 * USDC, secret).unwrap();

    let state = fetch_job(&env.svm, &job);
    assert_eq!(state.status, JobStatus::Deposited);
    assert_eq!(state.driver, Pubkey::default());
    assert_eq!(state.route, "부산신항 3부두 → 웅동 배후단지 물류창고");
    assert_eq!(balance(&env.svm, &env.client.pubkey(), &env.mint), 500 * USDC);
    let vault = vault_pda(&job);
    let v = env.svm.get_account(&vault).unwrap();
    assert_eq!(TokenAccount::try_deserialize(&mut v.data.as_slice()).unwrap().amount, 500 * USDC);

    // 기사는 배정 전 정산 불가
    let driver = env.driver.pubkey();
    assert!(settle(&mut env, job, 2, secret).is_err());

    // 원청/기사는 배차 불가 (broker 만 서명 가능)
    assert!(assign(&mut env, job, 0, driver, 1000).is_err());
    assert!(assign(&mut env, job, 2, driver, 1000).is_err());
    // 수수료 합계 상한 10% 초과 거부
    assert!(assign(&mut env, job, 1, driver, 1001).is_err());
    assert!(assign(&mut env, job, 1, driver, 1500).is_err());
    // 중간업체 본인을 기사로 배정 불가
    let broker = env.broker.pubkey();
    assert!(assign(&mut env, job, 1, broker, 1000).is_err());

    assign(&mut env, job, 1, driver, 1000).unwrap();
    let state = fetch_job(&env.svm, &job);
    assert_eq!(state.status, JobStatus::Assigned);
    assert_eq!(state.driver, driver);
    assert_eq!(state.broker_fee_bps, 1000);

    // 배차 이후 잠금: 재배차·취소 불가
    assert!(assign(&mut env, job, 1, driver, 0).is_err());
    assert!(cancel(&mut env, job).is_err());

    // 틀린 비밀값 거부, 기사 외 서명자 거부
    assert!(settle(&mut env, job, 2, "wrong-secret").is_err());
    assert!(settle(&mut env, job, 1, secret).is_err());

    let client_lamports_before = env.svm.get_balance(&env.client.pubkey()).unwrap();
    settle(&mut env, job, 2, secret).unwrap();

    assert_eq!(balance(&env.svm, &broker, &env.mint), 50 * USDC);
    assert_eq!(balance(&env.svm, &driver, &env.mint), 450 * USDC);
    assert!(env.svm.get_account(&vault).map_or(true, |a| a.lamports == 0));
    // 금고 렌트가 원청에게 반환됨
    assert!(env.svm.get_balance(&env.client.pubkey()).unwrap() > client_lamports_before);
    let state = fetch_job(&env.svm, &job);
    assert_eq!(state.status, JobStatus::Settled);
    assert!(state.settled_at > 0);

    // 이중 정산 불가
    assert!(settle(&mut env, job, 2, secret).is_err());
}

#[test]
fn cancel_before_assignment_refunds_client() {
    let mut env = setup();
    let job = create_job(&mut env, 7, 300 * USDC, "s3cret").unwrap();
    assert_eq!(balance(&env.svm, &env.client.pubkey(), &env.mint), 700 * USDC);
    cancel(&mut env, job).unwrap();
    assert_eq!(balance(&env.svm, &env.client.pubkey(), &env.mint), 1_000 * USDC);
    assert_eq!(fetch_job(&env.svm, &job).status, JobStatus::Cancelled);
    // 취소된 일감은 배차 불가
    let driver = env.driver.pubkey();
    assert!(assign(&mut env, job, 1, driver, 500).is_err());
}

#[test]
fn zero_fee_and_max_fee() {
    let mut env = setup();
    let driver = env.driver.pubkey();
    let broker = env.broker.pubkey();

    let j1 = create_job(&mut env, 10, 100 * USDC, "x").unwrap();
    assign(&mut env, j1, 1, driver, 0).unwrap();
    settle(&mut env, j1, 2, "x").unwrap();
    assert_eq!(balance(&env.svm, &broker, &env.mint), 0);
    assert_eq!(balance(&env.svm, &driver, &env.mint), 100 * USDC);

    let j2 = create_job(&mut env, 11, 200 * USDC, "y").unwrap();
    // 상한 정확히 10% 는 허용
    assign(&mut env, j2, 1, driver, 1000).unwrap();
    settle(&mut env, j2, 2, "y").unwrap();
    assert_eq!(balance(&env.svm, &broker, &env.mint), 20 * USDC);
    assert_eq!(balance(&env.svm, &driver, &env.mint), 280 * USDC);
}

#[test]
fn rejects_zero_amount_and_overdraft() {
    let mut env = setup();
    assert!(create_job(&mut env, 1, 0, "z").is_err());
    assert!(create_job(&mut env, 2, 1_001 * USDC, "z").is_err());
}

#[test]
fn profiles_and_role_enforcement() {
    let mut env = setup();

    // 지갑당 1회만 가입 가능
    assert!(register(&mut env.svm, &env.broker, Role::Driver, "중복").is_err());

    // 빈 이름 거부
    let stranger = Keypair::new();
    env.svm.airdrop(&stranger.pubkey(), 1_000_000_000).unwrap();
    assert!(register(&mut env.svm, &stranger, Role::Driver, "   ").is_err());

    // 가입하지 않은 지갑을 중간업체로 지정 불가
    let unknown = Keypair::new().pubkey();
    assert!(create_job_with_broker(&mut env, 1, 10 * USDC, "s", unknown).is_err());
    // 기사로 가입한 지갑을 중간업체로 지정 불가
    let driver = env.driver.pubkey();
    assert!(create_job_with_broker(&mut env, 2, 10 * USDC, "s", driver).is_err());

    let job = create_job(&mut env, 3, 10 * USDC, "s").unwrap();
    // 가입하지 않은 지갑 / 원청 지갑에게 배차 불가
    assert!(assign(&mut env, job, 1, stranger.pubkey(), 500).is_err());
    let client = env.client.pubkey();
    assert!(assign(&mut env, job, 1, client, 500).is_err());

    // 기사로 가입하면 배차 가능
    register(&mut env.svm, &stranger, Role::Driver, "박기사").unwrap();
    assign(&mut env, job, 1, stranger.pubkey(), 500).unwrap();
}

#[test]
fn unregistered_client_cannot_create_job() {
    let mut env = setup();
    // 원청 자리에 가입 안 된 새 지갑을 넣어 실행
    let outsider = Keypair::new();
    env.svm.airdrop(&outsider.pubkey(), 1_000_000_000).unwrap();
    env.client = outsider;
    assert!(create_job(&mut env, 9, 1, "s").is_err());
}

#[test]
fn multi_party_fees_total_capped_at_10_percent() {
    let mut env = setup();
    let (referral, plate, stranger) = (Keypair::new(), Keypair::new(), Keypair::new());
    for k in [&referral, &plate, &stranger] {
        env.svm.airdrop(&k.pubkey(), 1_000_000_000).unwrap();
    }
    register(&mut env.svm, &referral, Role::Broker, "부산일감소개").unwrap();
    register(&mut env.svm, &plate, Role::Broker, "신항지입").unwrap();
    let (r, p) = (referral.pubkey(), plate.pubkey());
    let (driver, broker, client) = (env.driver.pubkey(), env.broker.pubkey(), env.client.pubkey());
    let party = |wallet: Pubkey, kind: PartyKind, fee_bps: u16| FeeParty { wallet, kind, fee_bps };

    let job = create_job(&mut env, 21, 500 * USDC, "stack").unwrap();

    // 한 곳씩은 10% 이하여도, 합계 11% → 거부 (겹겹이 떼기 차단)
    let over = [party(r, PartyKind::Referral, 300), party(p, PartyKind::Plate, 300)];
    assert!(assign_with(&mut env, job, 1, driver, 500, &over, None).is_err());
    // 추가 단계 3곳 → 거부
    let three = [party(r, PartyKind::Referral, 100), party(p, PartyKind::Plate, 100), party(stranger.pubkey(), PartyKind::Carrier, 100)];
    assert!(assign_with(&mut env, job, 1, driver, 100, &three, None).is_err());
    // 중복·배차 중간업체 본인·기사·미가입 지갑·원청 지갑 → 거부
    for bad in [
        vec![party(r, PartyKind::Referral, 100), party(r, PartyKind::Plate, 100)],
        vec![party(broker, PartyKind::Referral, 100)],
        vec![party(driver, PartyKind::Referral, 100)],
        vec![party(stranger.pubkey(), PartyKind::Referral, 100)],
        vec![party(client, PartyKind::Referral, 100)],
    ] {
        assert!(assign_with(&mut env, job, 1, driver, 100, &bad, None).is_err());
    }
    // 프로필 계좌를 빼거나 바꿔치기 → 거부
    let ok = [party(r, PartyKind::Referral, 300), party(p, PartyKind::Plate, 200)];
    assert!(assign_with(&mut env, job, 1, driver, 500, &ok, Some(vec![profile_pda(&r)])).is_err());
    assert!(assign_with(&mut env, job, 1, driver, 500, &ok, Some(vec![profile_pda(&p), profile_pda(&r)])).is_err());

    // 합계 정확히 10% (배차 5% + 일감 소개 3% + 번호판 2%) → 허용, 모두 장부에 공개
    assign_with(&mut env, job, 1, driver, 500, &ok, None).unwrap();
    let state = fetch_job(&env.svm, &job);
    assert_eq!(state.status, JobStatus::Assigned);
    assert_eq!(state.extra_parties, ok.to_vec());

    // 정산 계좌 순서가 틀리거나 빠지면 거부
    assert!(settle_with(&mut env, job, 2, "stack", &[p, r]).is_err());
    assert!(settle_with(&mut env, job, 2, "stack", &[r]).is_err());
    assert!(settle_with(&mut env, job, 2, "stack", &[]).is_err());

    // 한 번의 거래로 4곳에 동시에: 25 / 15 / 10 / 기사 450
    settle_with(&mut env, job, 2, "stack", &[r, p]).unwrap();
    assert_eq!(balance(&env.svm, &broker, &env.mint), 25 * USDC);
    assert_eq!(balance(&env.svm, &r, &env.mint), 15 * USDC);
    assert_eq!(balance(&env.svm, &p, &env.mint), 10 * USDC);
    assert_eq!(balance(&env.svm, &driver, &env.mint), 450 * USDC);
    assert_eq!(fetch_job(&env.svm, &job).status, JobStatus::Settled);
    // 정산 뒤 추가 정산(추가 공제) 불가
    assert!(settle_with(&mut env, job, 2, "stack", &[r, p]).is_err());
}
