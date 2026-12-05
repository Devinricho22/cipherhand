# CipherHand — 3-Minute Pitch Script (for Devin to record himself)

**Rules reminder:** the Zama Season 5 pitch must be a REAL person with a real
voice — AI-generated video or voice will not be considered. Record yourself
(phone camera is fine), read naturally, don't rush. The script below is ~400
words ≈ 3 minutes at a relaxed pace. Indonesian-accented English is fine.

---

## Spoken script

> Hi, I'm Devin Rico, and this is CipherHand — rock-paper-scissors where nobody
> can cheat, built on the Zama Protocol.
>
> Rock-paper-scissors sounds simple, but on a blockchain it's almost impossible
> to play fairly. It's a game of hidden moves. If the house shows its move
> first, you just play the counter and always win. If you show yours first, the
> house counters you. The old workaround, commit-and-reveal, needs extra
> transactions, leaks your move afterwards, and falls apart when someone
> refuses to reveal.
>
> CipherHand fixes this with fully homomorphic encryption — FHE. Here's how a
> round works. First, the contract draws the house move on-chain, as an
> encrypted value. It's locked in before I play, but nobody can read it — not
> me, not the house, nobody. Then I pick rock, paper, or scissors. My move is
> encrypted right here in my browser, and it's submitted to the chain still
> encrypted. It never exists on-chain in plaintext — not during the round, not
> after, not ever.
>
> The contract then computes the winner entirely on encrypted data: my move
> minus the house move, modulo three. Only two things are ever revealed: the
> result, and the house's move — so anyone can audit that the house really
> played the move it committed to before I moved. My move stays secret forever.
> There's also a public scoreboard tracking wins, losses, draws, and streaks.
>
> Let me show you a round. [play a round on screen] I choose… and the house
> played… — and notice, the chain can prove the house didn't cheat, but it can
> never tell you what I played.
>
> Everything runs on Sepolia testnet — no real money, no tokens, just the game.
> The full test suite runs locally and proves the fairness properties,
> including that my move mathematically cannot be decrypted by anyone.
>
> CipherHand is a small game, but it shows something big: with FHE, hidden
> information stops being a problem you work around — it becomes something you
> can build on. Sealed bids, hidden hands, secret votes… they can all work
> like this. Thank you.

*(Fill the two "…" in the demo line with the actual moves from the round you
record, or just gesture at the screen and let the UI speak.)*

---

## Shot list

| # | Time | Shot | Notes |
|---|---|---|---|
| 1 | 0:00–0:20 | You, face to camera, say your name + one-liner | Natural light, quiet room. Phone on a stack of books is fine. |
| 2 | 0:20–0:55 | Still you talking (the "why it's impossible" part) | Optional: cut to the CipherHand page (docs site) while you keep talking. |
| 3 | 0:55–1:50 | Screen recording of the game page while you narrate the round flow | Show the "how it works" section; highlight: sealed house move → your encrypted move → encrypted judging → audit. |
| 4 | 1:50–2:25 | Play ONE real round on screen: click a move, show the result panel | If the Sepolia deployment isn't live yet, show the local mock test run passing instead (`npx hardhat test` output) and say the demo runs on the verified local build. |
| 5 | 2:25–2:50 | Show the scoreboard + the GitHub repo page briefly | Mention the test suite proves the player move cannot be decrypted. |
| 6 | 2:50–3:00 | Back to you, closing line + thank you | End cleanly; total runtime target ≤ 3:00. |

## Recording checklist

- [ ] Landscape or portrait both fine; keep your face visible in shots 1, 2, 6.
- [ ] Speak the script in your own words if a line feels stiff — content matters, not exact wording.
- [ ] Total length at or under 3 minutes.
- [ ] Upload as the pitch video link requested in the submission form (YouTube unlisted/public is fine).
