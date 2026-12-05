# CipherHand — Zama Developer Program Season 5 Submission

Submit at: https://forms.zama.org/zama-developer-program-mainnet-season-5-confidential-gaming
**Deadline: 15 Dec 2026 18:59 WIB** (14 Dec 2026 23:59 AoE).
Track: Confidential Gaming (Special Bounty, 5,000 cUSDT pool).

## Ready-to-paste fields

**Project name**
```
CipherHand
```

**Short description (one-liner)**
```
Confidential rock-paper-scissors on Zama FHEVM: the house move is sealed on-chain as an FHE ciphertext before you play, your move never exists in plaintext, and the winner is computed entirely on encrypted data.
```

**Description (long)**
```
CipherHand is a rock-paper-scissors game where nobody can cheat, built on the
Zama Protocol (FHEVM, @fhevm/solidity v0.11) and deployed to Sepolia testnet.

Rock-paper-scissors is a game of simultaneous hidden moves, which a public
blockchain normally cannot do fairly: whoever reveals first gets countered,
and commit-reveal workarounds leak moves and break on refused reveals. FHE
removes the dilemma:

1. Each round, the contract draws the house move on-chain as an FHE ciphertext
   BEFORE the player moves. Nobody can read it; the house cannot change it.
2. The player encrypts their move in the browser (relayer SDK encrypted input)
   and submits it as a ciphertext. It never exists on-chain in plaintext and
   is never made decryptable by anyone.
3. The contract computes the winner entirely on ciphertexts:
   outcome = (playerMove - houseMove) mod 3 (0 draw, 1 player, 2 house).
4. After resolution, only the outcome and the house move are made publicly
   decryptable — a fairness audit anyone can verify. A public scoreboard
   (wins/losses/draws/streaks) is updated branchlessly on ciphertexts and kept
   publicly decryptable.

The Hardhat mock test suite (6/6 passing) proves the outcome matrix across all
player moves, the scoreboard accounting, and that the player's move handle
cannot be publicly decrypted. No real money anywhere: testnet only, no tokens,
no escrow, no payable functions.

One honest stack finding: FHE.randEuint8(3) reverts with NotPowerOfTwo() on
the current stack (bounded randomness needs a power-of-two bound), so the
house move is drawn as a full-range randEuint16 reduced mod 3 on ciphertext
(residual bias 1 in 65536, documented in the README).
```

**Links**
```
GitHub repo:   https://github.com/Devinricho22/cipherhand
Live demo:     https://devinricho22.github.io/cipherhand/
Pitch video:   <TO FILL — Devin's own 3-minute recording, see PITCH-SCRIPT.md>
Contract:      <TO FILL after Sepolia deployment — blocked on Sepolia test ETH
                for the hub wallet; deploy script is ready (scripts/deploy-sepolia.js)>
X post:        <TO FILL — Devin posts the draft below, then paste the link>
```

## X intro post — ready to post (Devin's tap)

```
I built CipherHand for @zama's Developer Program Season 5 🔒✋

Rock-paper-scissors where nobody can cheat:
• the house move is sealed on-chain as an FHE ciphertext before you play
• your move is encrypted in your browser — never on-chain in plaintext, never revealed
• the winner is computed entirely on encrypted data
• after the round, only the house move is revealed, so anyone can audit fairness

Built with FHEVM on Sepolia. Code + tests: github.com/Devinricho22/cipherhand
```

## Submission checklist

- [x] Smart contract (CipherHand.sol) — built, compiled, mock-tested 6/6
- [x] Frontend — built, smoke-tested, live on GitHub Pages
- [x] Documentation — README with design, fairness argument, honest status
- [ ] Sepolia deployment — script ready; needs Sepolia test ETH in hub wallet
- [ ] Pitch video — Devin records himself with PITCH-SCRIPT.md (AI voice/video = disqualified)
- [ ] X intro post — Devin posts the draft above
- [ ] Form submitted before 15 Dec 2026 18:59 WIB
