# 부산항 운임 에스크로 (Port Escrow) — Solana Devnet MVP

부산항 배후단지 물류 현장에서 원청이 지급한 운송료가 중간업체(주선사/지입사)에 의해 유용·체불되는 문제를
**스마트 컨트랙트 금고(PDA) + 도착 QR 인증 + 즉시 자동 분할 정산**으로 막는 MVP입니다.

```
원청(client) ──예치──▶ 🔒 금고(Vault PDA) ──도착 QR 인증 시 단일 트랜잭션──┬─▶ 중간업체(broker)  수수료 (중간 단계 합계 ≤10%)
                                                                       └─▶ 기사(driver)      나머지 전액
중간업체: 기사 배정 + 수수료율 설정만 가능 (출금 권한 없음)
```

## 구성

| 경로 | 내용 |
|---|---|
| `programs/port-escrow` | Anchor 1.x 프로그램 (Rust) |
| `programs/port-escrow/tests/test_escrow.rs` | LiteSVM 통합 테스트 (빌드된 `.so` 로 전체 시나리오 검증) |
| `app/` | Next.js 16 (App Router) + **MUI 9** 프론트엔드 · 네오 브루탈리즘(파랑 #0088FF·하늘색) · 폰트: 제목/버튼 **Gugi**, 본문 **IBM Plex Sans KR** |
| `app/lib/theme.ts` | MUI 테마 (굵은 검정 테두리, 하드 섀도우, 호버 시 테두리 3px→5px) |
| `app/lib/escrow.ts` | PDA·인스트럭션 빌더 (ATA 멱등 생성 포함) — UI 와 E2E 스크립트가 공유 |
| `app/scripts/e2e-local.ts` | 로컬 밸리데이터 대상 E2E (UI 와 동일한 빌더 사용) |

## 온체인 프로그램

- 프로그램 ID: `E2zKwWrPL8ZpYNozrg43ApK3Ev1GkhaqC7oNj4J6rwAo` (`target/deploy/port_escrow-keypair.json`)
- `JobEscrow` PDA: `["job", client, job_id(u64 LE)]`
- 금고 PDA(토큰 계좌, authority = JobEscrow): `["vault", job]`
- 테스트 USDC 민트 PDA(6 decimals, mint authority = 민트 자신): `["test-usdc"]`
- 회원 프로필 PDA: `["profile", wallet]` — 역할(원청/중간업체/기사), 이름, 소속 (지갑당 1개)

| 인스트럭션 | 서명자 | 조건 / 동작 |
|---|---|---|
| `register_profile(role, name, org)` | 누구나 (지갑당 1회) | 회원가입. 역할 프로필 PDA 생성 |
| `create_job(job_id, total_amount, broker, secret_hash, route)` | 원청으로 가입한 지갑 | `broker` 가 중간업체로 가입돼 있어야 함. 원청 → 금고로 운임 전송, `Deposited` |
| `cancel_job()` | 원청 | `Deposited` 일 때만. 금고 전액 환불 + 금고 계정 종료(렌트 반환), `Cancelled` |
| `assign_driver(driver, broker_fee_bps)` | 장부의 중간업체 | `Deposited`, `배차 수수료 + 추가 중간 단계(최대 2곳) 합계 ≤ 1000`, `driver` 가 기사로 가입돼 있어야 함. 저장 후 `Assigned` 잠금 |
| `complete_and_settle(secret)` | 장부의 기사 | `Assigned`, `sha256(secret) == secret_hash`. 수수료/운임 분할 전송, 금고 종료, `Settled` |
| `init_test_mint()` / `faucet()` | 누구나 | **Devnet 시연용 헬퍼** — 테스트 USDC 1,000개 발행 |

명세 대비 추가/보완 사항
- `route`(운송 구간) 필드를 온체인에 저장 → QR 정산 페이지가 서버 없이 구간을 표시.
- `created_at`, `settled_at`, PDA bump 저장.
- 중간업체가 **자기 자신을 기사로 배정**하는 우회(운임 전액 탈취)를 차단.
- 정산·취소 후 빈 금고 토큰 계정을 닫아 렌트(SOL)를 원청에게 반환.
- 수수료 계산은 u128 로 오버플로우 방지, 내림 처리(잔여 단위는 기사에게).
- 테스트 USDC 를 서버 비밀키 없이 발급하도록 프로그램 내 faucet 추가 (메인넷 배포 시 제거).

## 빌드 & 테스트

```bash
anchor build                 # target/deploy/port_escrow.so, target/idl, target/types 생성
cargo test -p port-escrow    # 단위 + LiteSVM 통합 테스트 (anchor build 이후)
```

UI 빌더 E2E (로컬 밸리데이터):

```bash
solana-test-validator --reset --bpf-program E2zKwWrPL8ZpYNozrg43ApK3Ev1GkhaqC7oNj4J6rwAo target/deploy/port_escrow.so
cd app && RPC=http://127.0.0.1:8899 npm run e2e:local
```

## Devnet 배포 (완료: 2026-12-09)

- 프로그램: [`E2zKwWrPL8ZpYNozrg43ApK3Ev1GkhaqC7oNj4J6rwAo`](https://solscan.io/account/E2zKwWrPL8ZpYNozrg43ApK3Ev1GkhaqC7oNj4J6rwAo?cluster=devnet) (업그레이드 권한: `~/.config/solana/id.json`)
- 테스트 USDC 민트: [`6tdkGEcKxt9VvvdPuV8RiCNN6PmZqpfP8RvosuKzUY2k`](https://solscan.io/token/6tdkGEcKxt9VvvdPuV8RiCNN6PmZqpfP8RvosuKzUY2k?cluster=devnet) (소수점 6자리, faucet 으로 1,000개씩 발행)

**주의: Devnet(Agave 4.5)은 SBPF v3 바이너리만 배포를 허용합니다.** 기본 `anchor build` 결과(v0)는
`Detected sbpf_version required by the executable which are not enabled` 로 거부되므로, 배포용은 아래처럼 따로 빌드합니다.

```bash
# 배포용 (SBPF v3, platform-tools v1.58)
cargo build-sbf --manifest-path programs/port-escrow/Cargo.toml --sbf-out-dir target/deploy --tools-version v1.58 --arch v3
anchor deploy --provider.cluster devnet

# 배포 후 실제 Devnet 에서 전체 흐름 검증 (배포 지갑이 임시 지갑에 소량 SOL 지급)
cd app && npm run smoke:devnet
```

로컬 테스트(LiteSVM 0.10 = Agave 3.x)는 v3 를 실행하지 못하므로 `anchor build`(기본 v0) 후 `cargo test` 를 실행하세요.
프로그램을 수정하면 `cd app && npm run sync-idl` 로 IDL 을 동기화합니다.

## 프론트엔드 실행

```bash
cd app
cp .env.example .env.local   # 필요 시 RPC / APP_URL 수정
npm install
npm run dev                  # http://localhost:3000
```

### 화면 구성

| 경로 | 내용 |
|---|---|
| `/` | 랜딩: 헤드라인 + 시작하기 → 기사 / 중간업체 / 원청 "지갑으로 계속하기" → 신규면 계정 생성, 기존이면 로그인 |
| `/{client,broker,driver}/signup` | 지갑 연결 → 이름·소속 입력 → 온체인 프로필 등록 |
| `/{client,broker,driver}/login` | 지갑 연결 → 프로필 역할 확인 → 대시보드로 이동 |
| `/client` · `/broker` · `/driver` | 역할별 대시보드 (로그인 필요). 자금 흐름 현황판 포함 |
| `/settle?jobId=…&secret=…` | QR 도착 인증 및 정산 |

회원가입/로그인은 서버 없이 **지갑 + 온체인 프로필**로 동작합니다. 이메일/비밀번호는 없으며, 입력한 이름·소속은 블록체인에 공개됩니다.

### 시연 순서 (지갑 3개: 원청 / 중간업체 / 기사)
1. 각 지갑을 Devnet 으로 설정 → 랜딩에서 **시작하기** → 역할의 **지갑으로 계속하기** → 계정 생성 (SOL 이 없으면 **SOL 받기**).
2. 원청: 대시보드에서 **USDC 1,000 받기** → 중간업체를 이름으로 선택, 운임 입력 → **금고에 예치 및 일감 등록** → QR 표시.
3. 중간업체: 기사를 이름으로 선택, 수수료율 설정 → **배차 확정**.
4. 기사 휴대폰으로 QR 스캔 → `/settle` 에서 기사 지갑 연결 → **도착 인증 및 즉시 정산 받기** → 영수증 + Solscan 링크.
5. 상단 **실시간 자금 흐름 현황판**에서 원청 → 금고 → 중간업체/기사 잔액 이동 확인.

### 휴대폰 QR 스캔 팁
- `localhost` 로 띄운 QR 은 휴대폰에서 열리지 않습니다. 같은 Wi-Fi 에서 `npm run dev -- -H 0.0.0.0` 후
  `http://<노트북 LAN IP>:3000` 으로 접속하거나, Vercel 등에 배포 후 `NEXT_PUBLIC_APP_URL` 지정.
- iOS 기본 브라우저에는 지갑이 없으므로 정산 페이지의 **Phantom/Solflare 에서 열기** 버튼으로 지갑 앱 내장 브라우저에서 엽니다.
  Android Chrome 은 Mobile Wallet Adapter 로 바로 연결됩니다.

## 보안 메모 (MVP 한계)
- QR 비밀값은 원청 브라우저 `localStorage` 에만 보관됩니다(온체인엔 해시만). 다른 기기에서는 QR 재표시 불가.
- 비밀값은 정산 트랜잭션 인자로 공개되지만, 정산은 장부에 등록된 기사만 서명할 수 있고 1회로 종료되므로 재사용 위험이 없습니다.
- 정산 전 QR 이 유출되면 *배정된 기사*가 도착 전에 정산할 수 있습니다 → 실서비스에서는 위치/시간 조건 또는 원청 공동서명 추가 권장.
- `faucet` 은 누구나 무제한 발행 가능한 테스트 전용 기능입니다.

## 제출물 (media/out/)

| 파일 | 내용 |
|---|---|
| `부산항_운임_에스크로_발표장표.pdf` | 발표 장표 13쪽 (본문 10 + 부록: 사용 흐름 · 기술/검증 · 인용 기사 출처) |
| `pitch.mp4` (+ `pitch.srt`) | 피치 영상 1920×1080 약 70초, 자막 + 배경음악 (음성 없음) |
| `demo.mp4` (+ `demo.srt`) | 데모 영상 1920×1080 약 77초, Devnet 실거래 4건 녹화 |

장표와 피치 영상은 같은 원본 `media/pitch/slides.html` 에서 나옵니다. 문구를 고친 뒤 다시 만들기:

```bash
cd app
npm run media:deck                                   # PDF 장표
npm run media:pitch                                  # 피치 영상
npm run media:demo:build                             # 데모 영상 (녹화본 재사용)
BASE=http://localhost:3005 npm run media:demo:record # 데모 다시 녹화 (개발 서버 필요, 실행마다 새 원청 지갑)
BASE=http://localhost:3005 npm run media:shots       # 장표용 앱 스크린샷
```

**배경음악 바꾸기:** 저작권 걱정 없는 곡(YouTube 오디오 보관함의 "저작자 표시 필요 없음" 곡, Pixabay Music 등)을
`media/music/bgm.mp3` 로 넣고 `npm run media:pitch && npm run media:demo:build` 를 실행하면 그 곡이 길이에 맞춰 반복·페이드됩니다.
파일이 없으면 자체 합성 음원(`scripts/media/music.ts`)을 씁니다.

`media/demo-wallets.json` 에는 데모용 **Devnet 전용 개인키**가 들어 있습니다. 공개 저장소에 올리지 마세요.
