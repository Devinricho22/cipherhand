// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, ebool, euint8, euint16, euint32, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title CipherHand — confidential rock-paper-scissors on Zama FHEVM
/// @notice Moves are encoded as 0 = rock, 1 = paper, 2 = scissors.
///
/// Confidentiality design:
/// - At the start of every round the house move is drawn ON-CHAIN as an FHE
///   ciphertext before the player moves. Nobody — not even the house — can
///   read it, and it cannot be changed afterwards. (Draw construction: a
///   full-range `FHE.randEuint16()` reduced mod 3 — see `_drawHouseMove` for
///   why a bounded randEuint8(3) cannot be used on this stack.)
/// - The player submits their move as an encrypted input (externalEuint8 +
///   input proof). It never exists on-chain in plaintext and is NEVER made
///   decryptable by anyone.
/// - The winner is computed entirely on ciphertexts:
///     outcome = (playerMove - houseMove) mod 3
///   where 0 = draw, 1 = player wins, 2 = house wins.
///   (Check against the encoding: rock(0) vs scissors(2): (0-2) mod 3 = 1 →
///   player wins. Paper(1) vs rock(0): 1 → player wins. Scissors(2) vs
///   paper(1): 1 → player wins. Correct.)
/// - After a round resolves, ONLY the outcome and the house move are made
///   publicly decryptable, so anyone can audit that the house played fair.
/// - The scoreboard (wins / losses / draws / current streak / best streak)
///   is public information: FHEVM cannot branch on a ciphertext to update
///   plaintext counters, so the counters are stored as ciphertexts that are
///   permanently made publicly decryptable after every update — anyone can
///   read the plaintext scoreboard at any time via public decryption.
contract CipherHand is ZamaEthereumConfig {
    struct Scoreboard {
        euint32 wins;
        euint32 losses;
        euint32 draws;
        euint32 currentStreak;
        euint32 bestStreak;
    }

    /// @dev Encrypted house move of the currently open round (never readable
    ///      until the round resolves).
    mapping(address => euint8) private _houseMove;
    /// @dev House move of the last resolved round (publicly decryptable).
    mapping(address => euint8) private _lastHouseMove;
    /// @dev Player move of the last resolved round (NEVER publicly decryptable).
    mapping(address => euint8) private _lastPlayerMove;
    /// @dev Outcome of the last resolved round: 0 draw, 1 player, 2 house (publicly decryptable).
    mapping(address => euint8) private _lastOutcome;
    mapping(address => Scoreboard) private _scoreboards;
    mapping(address => uint256) private _roundId;
    mapping(address => bool) private _roundOpen;
    mapping(address => bool) private _scoreInitialized;

    event RoundOpened(address indexed player, uint256 indexed roundId);
    event RoundResolved(address indexed player, uint256 indexed roundId);

    /// @notice Opens a round for the caller by drawing the house move on-chain
    ///         as a ciphertext. The first round of a player is opened with this
    ///         call; later rounds auto-open inside `play` (see below).
    function openRound() external {
        require(!_roundOpen[msg.sender], "CipherHand: round already open");
        _drawHouseMove(msg.sender);
    }

    /// @notice Plays the caller's move for the open round. The move arrives as
    ///         an encrypted input and is normalized mod 3 on ciphertext, so
    ///         any submitted value maps to rock/paper/scissors without ever
    ///         being revealed. Resolving the round makes the outcome and the
    ///         house move publicly decryptable, updates the public scoreboard,
    ///         and immediately draws the next round's house move
    ///         (rounds auto-advance).
    /// @param inputMove  Encrypted player move (externalEuint8 handle).
    /// @param inputProof Input proof produced by the relayer SDK.
    function play(externalEuint8 inputMove, bytes calldata inputProof) external {
        require(_roundOpen[msg.sender], "CipherHand: no open round - call openRound() first");

        euint8 house = _houseMove[msg.sender];

        euint8 move = FHE.fromExternal(inputMove, inputProof);
        euint8 playerMove = FHE.rem(move, 3);
        FHE.allowThis(playerMove);

        // outcome = (playerMove - houseMove) mod 3, computed on ciphertexts as
        // (playerMove + 3 - houseMove) rem 3. playerMove and houseMove are in
        // [0, 2], so playerMove + 3 - houseMove is in [1, 5] and the rem is
        // the true mod-3 result (no uint8 wraparound).
        euint8 outcome = FHE.rem(FHE.sub(FHE.add(playerMove, 3), house), 3);
        FHE.allowThis(outcome);

        _updateScoreboard(msg.sender, outcome);

        _lastPlayerMove[msg.sender] = playerMove;
        _lastHouseMove[msg.sender] = house;
        _lastOutcome[msg.sender] = outcome;

        // Fairness audit: only the outcome and the house move become public.
        // The player's move is deliberately never made decryptable.
        FHE.makePubliclyDecryptable(house);
        FHE.makePubliclyDecryptable(outcome);

        _roundOpen[msg.sender] = false;
        emit RoundResolved(msg.sender, _roundId[msg.sender]);

        // Auto-advance: draw the next round's house move right away.
        _drawHouseMove(msg.sender);
    }

    // ------------------------------------------------------------------ views

    /// @notice True while a round is open (house move drawn, awaiting play).
    function isRoundOpen(address player) external view returns (bool) {
        return _roundOpen[player];
    }

    /// @notice Id of the player's current round (increments every round).
    function currentRoundId(address player) external view returns (uint256) {
        return _roundId[player];
    }

    /// @notice Ciphertext handle of the current round's house move. This is
    ///         NOT decryptable while the round is open.
    function getHouseMoveHandle(address player) external view returns (euint8) {
        return _houseMove[player];
    }

    /// @notice Ciphertext handle of the last resolved round's house move
    ///         (publicly decryptable — fairness audit).
    function getLastHouseMoveHandle(address player) external view returns (euint8) {
        return _lastHouseMove[player];
    }

    /// @notice Ciphertext handle of the last resolved round's player move.
    ///         This handle is never made decryptable by anyone; it exists so
    ///         tests and auditors can confirm that property.
    function getLastPlayerMoveHandle(address player) external view returns (euint8) {
        return _lastPlayerMove[player];
    }

    /// @notice Ciphertext handle of the last resolved round's outcome
    ///         (0 = draw, 1 = player wins, 2 = house wins; publicly decryptable).
    function getLastOutcomeHandle(address player) external view returns (euint8) {
        return _lastOutcome[player];
    }

    /// @notice Ciphertext handles of the player's public scoreboard:
    ///         (wins, losses, draws, currentStreak, bestStreak). All five are
    ///         permanently publicly decryptable once the player has played.
    function getScoreboardHandles(
        address player
    ) external view returns (euint32 wins, euint32 losses, euint32 draws, euint32 currentStreak, euint32 bestStreak) {
        Scoreboard storage s = _scoreboards[player];
        return (s.wins, s.losses, s.draws, s.currentStreak, s.bestStreak);
    }

    // -------------------------------------------------------------- internals

    function _drawHouseMove(address player) internal {
        _roundId[player] += 1;
        // House-move draw. The natural encoding would be a bounded random in
        // [0, 3), but on the current FHEVM stack `FHE.randEuint8(3)` reverts
        // with `NotPowerOfTwo()`: bounded randomness requires a power-of-two
        // bound (verified empirically in the mock test suite — see README).
        // No power of two is divisible by 3, so instead we draw a full-range
        // euint16 (uniform in [0, 65535]) and reduce it mod 3 on ciphertext.
        // 65536 = 3 * 21845 + 1, so the residual bias is a single value in
        // 65536 (≈0.0015%) — the fairest construction this stack supports.
        euint16 draw = FHE.randEuint16();
        euint8 house = FHE.asEuint8(FHE.rem(draw, 3));
        FHE.allowThis(house);
        _houseMove[player] = house;
        _roundOpen[player] = true;
        emit RoundOpened(player, _roundId[player]);
    }

    /// @dev Branchless scoreboard update: every counter is updated with
    ///      FHE.select on the encrypted outcome, so the plaintext outcome is
    ///      never needed (and never revealed) inside the contract.
    function _updateScoreboard(address player, euint8 outcome) internal {
        Scoreboard storage s = _scoreboards[player];
        if (!_scoreInitialized[player]) {
            s.wins = FHE.asEuint32(0);
            s.losses = FHE.asEuint32(0);
            s.draws = FHE.asEuint32(0);
            s.currentStreak = FHE.asEuint32(0);
            s.bestStreak = FHE.asEuint32(0);
            _scoreInitialized[player] = true;
        }

        ebool isDraw = FHE.eq(outcome, 0);
        ebool isWin = FHE.eq(outcome, 1);
        ebool isLoss = FHE.eq(outcome, 2);

        s.wins = FHE.add(s.wins, FHE.select(isWin, FHE.asEuint32(1), FHE.asEuint32(0)));
        s.losses = FHE.add(s.losses, FHE.select(isLoss, FHE.asEuint32(1), FHE.asEuint32(0)));
        s.draws = FHE.add(s.draws, FHE.select(isDraw, FHE.asEuint32(1), FHE.asEuint32(0)));

        euint32 newStreak = FHE.select(isWin, FHE.add(s.currentStreak, FHE.asEuint32(1)), FHE.asEuint32(0));
        s.currentStreak = newStreak;
        s.bestStreak = FHE.select(FHE.gt(newStreak, s.bestStreak), newStreak, s.bestStreak);

        _publishScoreboard(player);
    }

    /// @dev The scoreboard is public: the contract keeps usage rights on the
    ///      counters and makes every counter publicly decryptable, so the
    ///      plaintext scoreboard can be read by anyone at any time.
    function _publishScoreboard(address player) internal {
        Scoreboard storage s = _scoreboards[player];
        FHE.allowThis(s.wins);
        FHE.allowThis(s.losses);
        FHE.allowThis(s.draws);
        FHE.allowThis(s.currentStreak);
        FHE.allowThis(s.bestStreak);
        FHE.makePubliclyDecryptable(s.wins);
        FHE.makePubliclyDecryptable(s.losses);
        FHE.makePubliclyDecryptable(s.draws);
        FHE.makePubliclyDecryptable(s.currentStreak);
        FHE.makePubliclyDecryptable(s.bestStreak);
    }
}
