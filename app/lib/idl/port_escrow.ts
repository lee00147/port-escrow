/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/port_escrow.json`.
 */
export type PortEscrow = {
  "address": "E2zKwWrPL8ZpYNozrg43ApK3Ev1GkhaqC7oNj4J6rwAo",
  "metadata": {
    "name": "portEscrow",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Busan port logistics freight escrow with instant split settlement"
  },
  "instructions": [
    {
      "name": "assignDriver",
      "docs": [
        "중간업체: 기사 지갑, 자기 수수료, 추가 중간 단계(최대 2곳)를 1회 확정한다.",
        "remaining_accounts: 추가 중간 단계 지갑들의 프로필 PDA (extra_parties 순서대로)"
      ],
      "discriminator": [
        222,
        32,
        132,
        58,
        16,
        87,
        122,
        60
      ],
      "accounts": [
        {
          "name": "broker",
          "docs": [
            "장부에 등록된 중간업체만 서명 가능. 금고 출금 권한은 없다."
          ],
          "signer": true,
          "relations": [
            "job"
          ]
        },
        {
          "name": "job",
          "writable": true
        },
        {
          "name": "driverProfile",
          "docs": [
            "배차할 기사는 기사로 가입된 지갑이어야 함"
          ],
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "arg",
                "path": "driver"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "driver",
          "type": "pubkey"
        },
        {
          "name": "brokerFeeBps",
          "type": "u16"
        },
        {
          "name": "extraParties",
          "type": {
            "vec": {
              "defined": {
                "name": "feeParty"
              }
            }
          }
        }
      ]
    },
    {
      "name": "cancelJob",
      "docs": [
        "원청: 배차 전(Deposited)에만 전액 환불받고 취소한다."
      ],
      "discriminator": [
        126,
        241,
        155,
        241,
        50,
        236,
        83,
        118
      ],
      "accounts": [
        {
          "name": "client",
          "writable": true,
          "signer": true,
          "relations": [
            "job"
          ]
        },
        {
          "name": "mint",
          "relations": [
            "job"
          ]
        },
        {
          "name": "job",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "job"
              }
            ]
          }
        },
        {
          "name": "clientToken",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "completeAndSettle",
      "docs": [
        "기사: 도착 QR의 비밀값으로 인증하고 즉시 분할 정산받는다.",
        "remaining_accounts: 추가 중간 단계 지갑들의 토큰 계좌(ATA, 쓰기 가능, extra_parties 순서대로)"
      ],
      "discriminator": [
        142,
        2,
        55,
        59,
        162,
        36,
        109,
        3
      ],
      "accounts": [
        {
          "name": "driver",
          "docs": [
            "장부에 등록된 기사만 서명 가능"
          ],
          "writable": true,
          "signer": true,
          "relations": [
            "job"
          ]
        },
        {
          "name": "mint",
          "relations": [
            "job"
          ]
        },
        {
          "name": "job",
          "writable": true
        },
        {
          "name": "broker",
          "relations": [
            "job"
          ]
        },
        {
          "name": "client",
          "writable": true,
          "relations": [
            "job"
          ]
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "job"
              }
            ]
          }
        },
        {
          "name": "brokerToken",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "broker"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "driverToken",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "driver"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        }
      ],
      "args": [
        {
          "name": "secret",
          "type": "string"
        }
      ]
    },
    {
      "name": "createJob",
      "docs": [
        "원청: 운임을 금고에 예치하고 일감을 등록한다."
      ],
      "discriminator": [
        178,
        130,
        217,
        110,
        100,
        27,
        82,
        119
      ],
      "accounts": [
        {
          "name": "client",
          "writable": true,
          "signer": true
        },
        {
          "name": "mint"
        },
        {
          "name": "clientProfile",
          "docs": [
            "원청으로 가입된 지갑만 일감 등록 가능"
          ],
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "client"
              }
            ]
          }
        },
        {
          "name": "brokerProfile",
          "docs": [
            "지정한 중간업체는 중간업체로 가입된 지갑이어야 함"
          ],
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "arg",
                "path": "broker"
              }
            ]
          }
        },
        {
          "name": "job",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  106,
                  111,
                  98
                ]
              },
              {
                "kind": "account",
                "path": "client"
              },
              {
                "kind": "arg",
                "path": "jobId"
              }
            ]
          }
        },
        {
          "name": "vault",
          "docs": [
            "금고: 일감 PDA가 authority인 토큰 계좌 (PDA: [\"vault\", job])"
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "job"
              }
            ]
          }
        },
        {
          "name": "clientToken",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "jobId",
          "type": "u64"
        },
        {
          "name": "totalAmount",
          "type": "u64"
        },
        {
          "name": "broker",
          "type": "pubkey"
        },
        {
          "name": "secretHash",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        },
        {
          "name": "route",
          "type": "string"
        }
      ]
    },
    {
      "name": "faucet",
      "docs": [
        "[Devnet 전용 헬퍼] 호출자에게 테스트용 USDC 1,000개를 발행한다."
      ],
      "discriminator": [
        0,
        98,
        59,
        30,
        144,
        142,
        113,
        12
      ],
      "accounts": [
        {
          "name": "user",
          "signer": true
        },
        {
          "name": "mint",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  101,
                  115,
                  116,
                  45,
                  117,
                  115,
                  100,
                  99
                ]
              }
            ]
          }
        },
        {
          "name": "userToken",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "user"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        }
      ],
      "args": []
    },
    {
      "name": "initTestMint",
      "docs": [
        "[Devnet 전용 헬퍼] 테스트용 가상 USDC 민트(PDA)를 1회 생성한다."
      ],
      "discriminator": [
        198,
        133,
        84,
        4,
        251,
        120,
        196,
        183
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "mint",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  101,
                  115,
                  116,
                  45,
                  117,
                  115,
                  100,
                  99
                ]
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "registerProfile",
      "docs": [
        "회원가입: 지갑에 역할(원청/중간업체/기사)과 이름·소속을 등록한다. (지갑당 1회)"
      ],
      "discriminator": [
        218,
        120,
        4,
        210,
        2,
        210,
        149,
        255
      ],
      "accounts": [
        {
          "name": "wallet",
          "writable": true,
          "signer": true
        },
        {
          "name": "profile",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "wallet"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "role",
          "type": {
            "defined": {
              "name": "role"
            }
          }
        },
        {
          "name": "name",
          "type": "string"
        },
        {
          "name": "org",
          "type": "string"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "jobEscrow",
      "discriminator": [
        189,
        224,
        160,
        70,
        105,
        78,
        115,
        151
      ]
    },
    {
      "name": "userProfile",
      "discriminator": [
        32,
        37,
        119,
        205,
        179,
        180,
        13,
        194
      ]
    }
  ],
  "events": [
    {
      "name": "jobSettled",
      "discriminator": [
        130,
        105,
        205,
        34,
        87,
        86,
        152,
        27
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "invalidAmount",
      "msg": "운임은 0보다 커야 합니다"
    },
    {
      "code": 6001,
      "name": "invalidBroker",
      "msg": "중간업체 주소가 올바르지 않습니다"
    },
    {
      "code": 6002,
      "name": "invalidDriver",
      "msg": "기사 주소가 올바르지 않습니다 (기본값 또는 중간업체 본인 지갑 불가)"
    },
    {
      "code": 6003,
      "name": "routeTooLong",
      "msg": "운송 구간 텍스트가 너무 깁니다"
    },
    {
      "code": 6004,
      "name": "feeTooHigh",
      "msg": "중간 단계 수수료 합계는 최대 10%(1000 bps)입니다"
    },
    {
      "code": 6005,
      "name": "invalidStatus",
      "msg": "현재 일감 상태에서는 수행할 수 없는 작업입니다"
    },
    {
      "code": 6006,
      "name": "invalidSecret",
      "msg": "도착 인증 비밀값이 일치하지 않습니다"
    },
    {
      "code": 6007,
      "name": "vaultUnderfunded",
      "msg": "금고 잔액이 예치 운임보다 적습니다"
    },
    {
      "code": 6008,
      "name": "mathOverflow",
      "msg": "산술 오버플로우"
    },
    {
      "code": 6009,
      "name": "invalidName",
      "msg": "이름은 1~48바이트로 입력하세요"
    },
    {
      "code": 6010,
      "name": "invalidOrg",
      "msg": "소속은 최대 64바이트입니다"
    },
    {
      "code": 6011,
      "name": "wrongRole",
      "msg": "해당 지갑의 가입 역할이 일치하지 않습니다"
    },
    {
      "code": 6012,
      "name": "tooManyParties",
      "msg": "추가 중간 단계는 최대 2곳입니다"
    },
    {
      "code": 6013,
      "name": "invalidParty",
      "msg": "추가 중간 단계 지갑이 올바르지 않습니다 (중복·기사·배차 중간업체 불가, 중간업체로 가입 필요)"
    },
    {
      "code": 6014,
      "name": "partyAccountMismatch",
      "msg": "정산 계좌 목록이 일감의 중간 단계와 일치하지 않습니다"
    }
  ],
  "types": [
    {
      "name": "feeParty",
      "docs": [
        "배정 때 공개·확정되는 추가 중간 단계와 수수료"
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "wallet",
            "type": "pubkey"
          },
          {
            "name": "kind",
            "type": {
              "defined": {
                "name": "partyKind"
              }
            }
          },
          {
            "name": "feeBps",
            "type": "u16"
          }
        ]
      }
    },
    {
      "name": "jobEscrow",
      "docs": [
        "일감별 에스크로 장부 (PDA: [\"job\", client, job_id_le])"
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "jobId",
            "type": "u64"
          },
          {
            "name": "client",
            "type": "pubkey"
          },
          {
            "name": "broker",
            "type": "pubkey"
          },
          {
            "name": "driver",
            "docs": [
              "배차 전에는 Pubkey::default()"
            ],
            "type": "pubkey"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "totalAmount",
            "type": "u64"
          },
          {
            "name": "brokerFeeBps",
            "docs": [
              "배차 중간업체 수수료"
            ],
            "type": "u16"
          },
          {
            "name": "extraParties",
            "docs": [
              "추가 중간 단계 (일감 소개·번호판 등). 배정 때 한 번에 확정"
            ],
            "type": {
              "vec": {
                "defined": {
                  "name": "feeParty"
                }
              }
            }
          },
          {
            "name": "secretHash",
            "docs": [
              "sha256(secret)"
            ],
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "jobStatus"
              }
            }
          },
          {
            "name": "route",
            "docs": [
              "운송 구간 (예: \"부산신항 3부두 → 웅동 배후단지 물류창고\")"
            ],
            "type": "string"
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "settledAt",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "vaultBump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "jobSettled",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "job",
            "type": "pubkey"
          },
          {
            "name": "broker",
            "type": "pubkey"
          },
          {
            "name": "driver",
            "type": "pubkey"
          },
          {
            "name": "brokerAmount",
            "type": "u64"
          },
          {
            "name": "otherFees",
            "docs": [
              "추가 중간 단계 수수료 합계"
            ],
            "type": "u64"
          },
          {
            "name": "driverAmount",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "jobStatus",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "deposited"
          },
          {
            "name": "assigned"
          },
          {
            "name": "settled"
          },
          {
            "name": "cancelled"
          }
        ]
      }
    },
    {
      "name": "partyKind",
      "docs": [
        "추가 중간 단계의 종류 (배차 중간업체 외)"
      ],
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "referral"
          },
          {
            "name": "plate"
          },
          {
            "name": "carrier"
          }
        ]
      }
    },
    {
      "name": "role",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "client"
          },
          {
            "name": "broker"
          },
          {
            "name": "driver"
          }
        ]
      }
    },
    {
      "name": "userProfile",
      "docs": [
        "지갑별 회원 프로필 (PDA: [\"profile\", wallet]). 지갑 1개 = 역할 1개.",
        "온체인에 공개되므로 연락처 등 민감정보는 저장하지 않는다."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "wallet",
            "type": "pubkey"
          },
          {
            "name": "role",
            "type": {
              "defined": {
                "name": "role"
              }
            }
          },
          {
            "name": "name",
            "type": "string"
          },
          {
            "name": "org",
            "type": "string"
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    }
  ],
  "constants": [
    {
      "name": "jobSeed",
      "type": "bytes",
      "value": "[106, 111, 98]"
    },
    {
      "name": "maxExtraParties",
      "docs": [
        "배차 중간업체 외에 추가로 붙을 수 있는 중간 단계 수 (일감 소개·번호판 등)"
      ],
      "type": "u8",
      "value": "2"
    },
    {
      "name": "maxTotalFeeBps",
      "docs": [
        "중간 단계 수수료 \"합계\" 상한: 10% (basis points).",
        "배차 중간업체 + 일감 소개 + 번호판(지입) 등 몇 곳이 끼든 모두 합쳐 10% 이하. 기사 몫은 최소 90%."
      ],
      "type": "u16",
      "value": "1000"
    },
    {
      "name": "profileSeed",
      "type": "bytes",
      "value": "[112, 114, 111, 102, 105, 108, 101]"
    },
    {
      "name": "testMintSeed",
      "type": "bytes",
      "value": "[116, 101, 115, 116, 45, 117, 115, 100, 99]"
    },
    {
      "name": "vaultSeed",
      "type": "bytes",
      "value": "[118, 97, 117, 108, 116]"
    }
  ]
};
