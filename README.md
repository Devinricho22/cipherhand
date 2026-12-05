# CipherHand — Confidential Rock-Paper-Scissors

**A rock-paper-scissors game where nobody can cheat, built on the Zama Protocol (FHEVM).**

The house move is drawn on-chain as an FHE ciphertext *before* you play — the house
cannot see it and cannot change it. Your move is encrypted in your browser and never
exists on-chain in plaintext. The winner is computed entirely on ciphertexts. After
each round, only the outcome and the house move become publicly decryptable, so
anyone can audit that the house played fair — while your move stays private forever.

Built for the **Zama Developer Program — Mainnet Season 5: Confidential Gaming**.
Testnet demo only: no real money, no tokens, no escrow, no payable functions.

![stack](https://img.shields.io/badge/Zama%20FHEVM-%40fhevm%2Fsolidity%200.11-blue) ![network](https://img.shields.io/badge/network-Sepolia%20testnet-green) ![license](https://img.shields.io/badge/license-MIT-yellow)

---

## Why this game only works with FHE

Rock-paper-scissors is a game of *simultaneous hidden moves*. On a normal blockchain
that is impossible without extra machinery:

- If the house publishes its move first, players copy the winning counter-move.
- If players publish first, the house (or anyone watching the mempool) counters them.
- The usual workaround — commit–reveal with hashes — needs two transactions per
  player per round, leaks the move after the reveal, and breaks if a player refuses
  to reveal.

Fully Homomorphic Encryption removes the dilemma instead of working around it:

1. **Sealed house move.** At the start of every round the contract draws the house
   move on-chain as a ciphertext (see "Randomness note" below). It is committed the
   moment the round opens, yet nobody — not the house, not validators, not other
   players — can read it.
2. **Sealed player move.** The player encrypts their move in the browser with the
   Zama relayer SDK and submits it as an encrypted input (`externalEuint8` + input
   proof). It never exists on-chain in plaintext and the contract **never** makes
   it decryptable by anyone.
3. **Encrypted judging.** The contract computes the winner on ciphertexts:
   `outcome = (playerMove − houseMove) mod 3`, where `0 = draw`, `1 = player wins`,
   `2 = house wins` (moves: `0 = rock`, `1 = paper`, `2 = scissors` — rock beats
   scissors: `(0 − 2) mod 3 = 1` ✓).
4. **Fairness audit.** After resolution, the contract makes *only* the outcome and
   the house move publicly decryptable. Anyone can re-check: the revealed house
   move is exactly the ciphertext that was committed before the player moved.
5. **Public scoreboard.** Wins / losses / draws / current streak / best streak are
   public information. FHEVM cannot branch on a ciphertext to update plaintext
   counters, so the counters live as ciphertexts updated branchlessly with
   `FHE.select` — and are permanently made publicly decryptable after every
   update, so the plaintext scoreboard can be read by anyone at any time.

Rounds auto-advance: resolving a round immediately draws the next round's house
move. The first round is opened with an explicit `openRound()` call.

### Randomness note (an honest stack finding)

The natural draw would be `FHE.randEuint8(3)`, but on the current FHEVM stack
(v0.11) that call **reverts with `NotPowerOfTwo()`** — bounded randomness requires
a power-of-two bound, and no power of two is divisible by 3. CipherHand therefore
draws a full-range `FHE.randEuint16()` (uniform in `[0, 65535]`) and reduces it
mod 3 on ciphertext. Since `65536 = 3·21845 + 1`, the residual bias is a single
value in 65536 (≈ 0.0015%) — the fairest construction this stack supports, and
the test suite includes a distribution probe over 30 rounds verifying the drawn
values stay in `{0, 1, 2}` and cover all three.

## Architecture

```
contracts/CipherHand.sol   The whole game: rounds, encrypted judging, scoreboard.
docs/                      Static frontend (GitHub Pages): index.html + app.js + config.js
scripts/deploy-sepolia.js  Sepolia deployment (hub wallet only, chain-asserted)
test/CipherHand.ts         Hardhat mock test suite (@fhevm/hardhat-plugin)
demo/transcript.txt        Full verification transcript (tests + smoke + deploy check)
```

**Contract API**

| Function | What it does |
|---|---|
| `openRound()` | Draws the house move (ciphertext) and opens the caller's round |
| `play(externalEuint8, bytes)` | Submits the encrypted move, resolves the round on ciphertexts, publishes outcome + house move, updates the scoreboard, auto-opens the next round |
| `isRoundOpen(player)` / `currentRoundId(player)` | Round state |
| `getLastOutcomeHandle(player)` | Outcome handle — publicly decryptable |
| `getLastHouseMoveHandle(player)` | House-move handle — publicly decryptable (audit) |
| `getLastPlayerMoveHandle(player)` | Player-move handle — **never** decryptable (exists so the property is testable) |
| `getScoreboardHandles(player)` | The five public scoreboard counter handles |

**Frontend flow** (`docs/app.js`, ethers v6 + `@zama-fhe/relayer-sdk` via CDN):
connect wallet on Sepolia → ensure a round is open → `createEncryptedInput` for the
chosen move → `play()` → `publicDecrypt` the outcome and house-move handles →
render the result and refresh the scoreboard. The contract address/ABI live in
`docs/config.js`; the deploy script rewrites the address after deployment.

## Setup & run

Requirements: Node ≥ 20.

```bash
npm ci
npx hardhat compile
npx hardhat test        # full mock suite — all FHE runs locally, no wallet needed
```

Frontend locally (static files only):

```bash
npx serve docs          # or: python3 -m http.server -d docs 8000
```

Playing for real needs a wallet on Sepolia and a deployed contract (below).

## Deploy to Sepolia

```bash
npx hardhat run scripts/deploy-sepolia.js
```

The script deploys **only** from the project hub wallet
`0x688485685188d6A2982E52582D15eF1E7C0DcaC5` (key read at runtime from a file
outside this repo — never committed), asserts the network is Sepolia
(chainId 11155111), refuses any other deployer, and writes the deployed address
into `docs/config.js`.

**Current status: deployment is prepared but not yet executed** — the hub wallet
holds 0 Sepolia ETH, and every faucet reachable from this environment is captcha-
or account-gated, so no deployment transaction has been sent. The script exits
cleanly at zero balance (see `demo/transcript.txt`); funding the hub address with
Sepolia test ETH and re-running the one command above completes the deployment.

## Verification status (honest)

Verified locally (evidence in `demo/transcript.txt`):

- ✅ Hardhat mock suite — **6/6 passing**: deploy; round opens with a hidden house
  move (public decryption of the open round's house move fails, as it must);
  `play()` without an open round reverts; 10 rounds playing all three moves with
  every outcome asserted against the RPS matrix using the publicly decrypted house
  move; scoreboard counters and streaks asserted exactly; the player's move handle
  **cannot** be publicly decrypted; per-player scoreboards stay independent;
  30-round house-move distribution probe stays in `{0,1,2}` and covers all three.
- ✅ Frontend smoke test (headless Chromium, local HTTP): page renders, zero
  uncaught JS errors from the app code, wallet-absent path is guarded. (The two
  CDN scripts cannot load from the build sandbox — no direct CDN egress — but load
  normally for real visitors.)
- ✅ Deploy script dry-verified against live Sepolia RPC: hub-only assertion and
  chain assertion pass; zero-balance blocker triggers correctly; nothing sent.

Needs a real wallet / funded deployment (not verifiable in this sandbox):

- ⏳ Live Sepolia deployment and an end-to-end browser game against it
  (blocked only on Sepolia test ETH for the hub wallet — see above).
- ⏳ Relayer SDK initialisation against the live Zama relayer from the browser.

## License

MIT — © Devin Rico. See [LICENSE](LICENSE).

## Attribution

Built on the [Zama Protocol](https://www.zama.org) (FHEVM), starting from the
official [fhevm-hardhat-template](https://github.com/zama-ai/fhevm-hardhat-template)
(`@fhevm/solidity` v0.11). Entry for the Zama Developer Program, Mainnet Season 5:
Confidential Gaming.
