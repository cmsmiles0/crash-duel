/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/crash_duel.json`.
 */
export type CrashDuel = {
  "address": "4W3HFWQroaGQ4hhHubJBoo8ch5D2bJ8HR6pnnHp4GqjU",
  "metadata": {
    "name": "crashDuel",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Two players, one rocket: cash out higher than your rival before it crashes. On MagicBlock Ephemeral Rollups with VRF."
  },
  "instructions": [
    {
      "name": "cancelDuel",
      "docs": [
        "Solana: take back the stake while nobody has joined. Both accounts close,",
        "so the creator also gets back the rent they paid to open the duel."
      ],
      "discriminator": [
        83,
        124,
        224,
        237,
        235,
        44,
        38,
        57
      ],
      "accounts": [
        {
          "name": "creator",
          "writable": true,
          "signer": true
        },
        {
          "name": "duel",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  117,
                  101,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "duel.id",
                "account": "duel"
              }
            ]
          }
        },
        {
          "name": "vault",
          "docs": [
            "Closing hands the creator everything in it: the stake and the rent."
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
                "path": "duel"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "cashOut",
      "docs": [
        "Rollup: lock in the current multiplier. No wallet popup: the session key signs.",
        "`at` is the multiplier the player saw when they tapped. Ticks keep landing",
        "while the cash-out travels, so the player gets what they saw, never more than",
        "the rocket has reached, and never less than one tick of growth."
      ],
      "discriminator": [
        1,
        110,
        57,
        58,
        159,
        157,
        243,
        192
      ],
      "accounts": [
        {
          "name": "signer",
          "signer": true
        },
        {
          "name": "duel",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  117,
                  101,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "duel.id",
                "account": "duel"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "at",
          "type": "u32"
        }
      ]
    },
    {
      "name": "createDuel",
      "docs": [
        "Solana: stake and open a duel for anyone to join."
      ],
      "discriminator": [
        49,
        28,
        93,
        11,
        75,
        242,
        69,
        165
      ],
      "accounts": [
        {
          "name": "creator",
          "writable": true,
          "signer": true
        },
        {
          "name": "duel",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  117,
                  101,
                  108
                ]
              },
              {
                "kind": "arg",
                "path": "id"
              }
            ]
          }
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
                "path": "duel"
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
          "name": "id",
          "type": "u64"
        },
        {
          "name": "stake",
          "type": "u64"
        },
        {
          "name": "session",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "delegateDuel",
      "docs": [
        "Solana: hand a joined duel to the Ephemeral Rollup."
      ],
      "discriminator": [
        126,
        33,
        7,
        30,
        154,
        115,
        199,
        100
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "bufferDuel",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  117,
                  102,
                  102,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "duel"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                52,
                3,
                123,
                129,
                111,
                150,
                75,
                123,
                49,
                7,
                84,
                137,
                139,
                169,
                244,
                8,
                219,
                212,
                107,
                179,
                168,
                223,
                221,
                243,
                238,
                15,
                148,
                243,
                165,
                207,
                171,
                199
              ]
            }
          }
        },
        {
          "name": "delegationRecordDuel",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "duel"
              }
            ],
            "program": {
              "kind": "account",
              "path": "delegationProgram"
            }
          }
        },
        {
          "name": "delegationMetadataDuel",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  105,
                  111,
                  110,
                  45,
                  109,
                  101,
                  116,
                  97,
                  100,
                  97,
                  116,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "duel"
              }
            ],
            "program": {
              "kind": "account",
              "path": "delegationProgram"
            }
          }
        },
        {
          "name": "duel",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  117,
                  101,
                  108
                ]
              },
              {
                "kind": "arg",
                "path": "id"
              }
            ]
          }
        },
        {
          "name": "ownerProgram",
          "address": "4W3HFWQroaGQ4hhHubJBoo8ch5D2bJ8HR6pnnHp4GqjU"
        },
        {
          "name": "delegationProgram",
          "address": "DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "id",
          "type": "u64"
        }
      ]
    },
    {
      "name": "finishDuel",
      "docs": [
        "Rollup: send the result back to Solana. Anyone may call it once the flight",
        "is over, or once it has run too long, so the stakes can never get stuck."
      ],
      "discriminator": [
        181,
        31,
        60,
        158,
        38,
        75,
        188,
        200
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "duel",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  117,
                  101,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "duel.id",
                "account": "duel"
              }
            ]
          }
        },
        {
          "name": "magicProgram",
          "address": "Magic11111111111111111111111111111111111111"
        },
        {
          "name": "magicContext",
          "writable": true,
          "address": "MagicContext1111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "joinDuel",
      "docs": [
        "Solana: match the stake and start the countdown. Sent together with",
        "`delegate_duel`, which hands the duel to the rollup."
      ],
      "discriminator": [
        7,
        247,
        76,
        103,
        101,
        139,
        254,
        61
      ],
      "accounts": [
        {
          "name": "challenger",
          "writable": true,
          "signer": true
        },
        {
          "name": "duel",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  117,
                  101,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "duel.id",
                "account": "duel"
              }
            ]
          }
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
                "path": "duel"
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
          "name": "session",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "processUndelegation",
      "discriminator": [
        196,
        28,
        41,
        206,
        48,
        37,
        51,
        167
      ],
      "accounts": [
        {
          "name": "baseAccount",
          "writable": true
        },
        {
          "name": "buffer",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  117,
                  110,
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  101,
                  45,
                  98,
                  117,
                  102,
                  102,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "baseAccount"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                181,
                183,
                0,
                225,
                242,
                87,
                58,
                192,
                204,
                6,
                34,
                1,
                52,
                74,
                207,
                151,
                184,
                53,
                6,
                235,
                140,
                229,
                25,
                152,
                204,
                98,
                126,
                24,
                147,
                128,
                167,
                62
              ]
            }
          }
        },
        {
          "name": "payer",
          "writable": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "accountSeeds",
          "type": {
            "vec": "bytes"
          }
        }
      ]
    },
    {
      "name": "settleDuel",
      "docs": [
        "Solana: pay the winner both stakes, or refund each player on a tie.",
        "Anyone may call this; the money only ever goes to the players. Then both",
        "accounts close and their rent goes back to the creator, who paid it."
      ],
      "discriminator": [
        148,
        90,
        251,
        130,
        217,
        144,
        190,
        239
      ],
      "accounts": [
        {
          "name": "duel",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  117,
                  101,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "duel.id",
                "account": "duel"
              }
            ]
          }
        },
        {
          "name": "vault",
          "docs": [
            "Closes after the payout, so only its rent is left to hand back."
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
                "path": "duel"
              }
            ]
          }
        },
        {
          "name": "creator",
          "writable": true
        },
        {
          "name": "challenger",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "tick",
      "docs": [
        "Rollup: ask the VRF oracle whether the rocket climbs or crashes next.",
        "Either player's client sends this as soon as the previous tick lands."
      ],
      "discriminator": [
        92,
        79,
        44,
        8,
        101,
        80,
        63,
        15
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "duel",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  117,
                  101,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "duel.id",
                "account": "duel"
              }
            ]
          }
        },
        {
          "name": "oracleQueue",
          "writable": true,
          "address": "5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc"
        },
        {
          "name": "programIdentity",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  105,
                  100,
                  101,
                  110,
                  116,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "vrfProgram",
          "address": "Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz"
        },
        {
          "name": "slotHashes",
          "address": "SysvarS1otHashes111111111111111111111111111"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "tickCallback",
      "docs": [
        "Rollup: called by the VRF oracle only. The rocket climbs or crashes."
      ],
      "discriminator": [
        82,
        46,
        188,
        60,
        153,
        28,
        142,
        59
      ],
      "accounts": [
        {
          "name": "vrfProgramIdentity",
          "docs": [
            "Scoped VRF identity PDA, bound to this program. Its presence as a signer proves",
            "the callback was issued by the VRF program for this program."
          ],
          "signer": true
        },
        {
          "name": "duel",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "randomness",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        },
        {
          "name": "nonce",
          "type": "u32"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "duel",
      "discriminator": [
        126,
        229,
        210,
        60,
        177,
        135,
        124,
        224
      ]
    },
    {
      "name": "vault",
      "discriminator": [
        211,
        8,
        232,
        43,
        2,
        152,
        117,
        119
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "badStake",
      "msg": "Stakes are 0.01, 0.05 or 0.1 SOL"
    },
    {
      "code": 6001,
      "name": "notOpen",
      "msg": "This duel is no longer open"
    },
    {
      "code": 6002,
      "name": "ownDuel",
      "msg": "You cannot duel yourself"
    },
    {
      "code": 6003,
      "name": "notCreator",
      "msg": "Only the creator can cancel"
    },
    {
      "code": 6004,
      "name": "notFlying",
      "msg": "The rocket is not flying"
    },
    {
      "code": 6005,
      "name": "notLaunched",
      "msg": "The rocket has not launched yet"
    },
    {
      "code": 6006,
      "name": "tickPending",
      "msg": "Already waiting for the next tick"
    },
    {
      "code": 6007,
      "name": "staleRandomness",
      "msg": "This randomness is for an older request"
    },
    {
      "code": 6008,
      "name": "unauthorized",
      "msg": "Only the two players can do that"
    },
    {
      "code": 6009,
      "name": "alreadyCashed",
      "msg": "You already cashed out"
    },
    {
      "code": 6010,
      "name": "stillFlying",
      "msg": "The flight is still going"
    },
    {
      "code": 6011,
      "name": "notFinished",
      "msg": "The result has not reached Solana yet"
    },
    {
      "code": 6012,
      "name": "wrongPlayer",
      "msg": "Wrong player account"
    }
  ],
  "types": [
    {
      "name": "duel",
      "docs": [
        "One duel. Lives on Solana, flies on the Ephemeral Rollup.",
        "`id` and `status` come first so the lobby can filter on them."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "id",
            "type": "u64"
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "duelStatus"
              }
            }
          },
          {
            "name": "stake",
            "docs": [
              "Lamports each player puts in."
            ],
            "type": "u64"
          },
          {
            "name": "players",
            "docs": [
              "Creator first, challenger second."
            ],
            "type": {
              "array": [
                "pubkey",
                2
              ]
            }
          },
          {
            "name": "sessions",
            "docs": [
              "Temporary browser keys that may play without wallet popups."
            ],
            "type": {
              "array": [
                "pubkey",
                2
              ]
            }
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "launchAt",
            "type": "i64"
          },
          {
            "name": "multiplier",
            "docs": [
              "Current multiplier in hundredths: 100 is 1.00x."
            ],
            "type": "u32"
          },
          {
            "name": "ticks",
            "type": "u16"
          },
          {
            "name": "crashed",
            "type": "bool"
          },
          {
            "name": "cashed",
            "docs": [
              "Each player's cash-out multiplier, 0 until they cash out."
            ],
            "type": {
              "array": [
                "u32",
                2
              ]
            }
          },
          {
            "name": "pending",
            "docs": [
              "Waiting for a VRF result."
            ],
            "type": "bool"
          },
          {
            "name": "nonce",
            "docs": [
              "Identifies the latest VRF request, so late results are ignored."
            ],
            "type": "u32"
          },
          {
            "name": "requestedSlot",
            "type": "u64"
          },
          {
            "name": "outcome",
            "type": {
              "defined": {
                "name": "outcome"
              }
            }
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
      "name": "duelStatus",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "open"
          },
          {
            "name": "flying"
          },
          {
            "name": "over"
          },
          {
            "name": "finished"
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
      "name": "outcome",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "undecided"
          },
          {
            "name": "creator"
          },
          {
            "name": "challenger"
          },
          {
            "name": "tie"
          }
        ]
      }
    },
    {
      "name": "vault",
      "docs": [
        "Holds both stakes. Never leaves Solana, so the money never moves to the rollup."
      ],
      "type": {
        "kind": "struct",
        "fields": []
      }
    }
  ]
};
