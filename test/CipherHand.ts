import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm } from "hardhat";
import { CipherHand, CipherHand__factory } from "../types";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

// Moves: 0 = rock, 1 = paper, 2 = scissors.
// outcome = (player - house) mod 3 → 0 draw, 1 player wins, 2 house wins.
function expectedOutcome(player: number, house: number): number {
  return (((player - house) % 3) + 3) % 3;
}

type Score = { wins: number; losses: number; draws: number; currentStreak: number; bestStreak: number };

function applyOutcome(score: Score, outcome: number) {
  if (outcome === 1) {
    score.wins += 1;
    score.currentStreak += 1;
    score.bestStreak = Math.max(score.bestStreak, score.currentStreak);
  } else if (outcome === 2) {
    score.losses += 1;
    score.currentStreak = 0;
  } else {
    score.draws += 1;
    score.currentStreak = 0;
  }
}

async function deployFixture() {
  const factory = (await ethers.getContractFactory("CipherHand")) as CipherHand__factory;
  const contract = (await factory.deploy()) as CipherHand;
  const address = await contract.getAddress();
  return { contract, address };
}

async function playMove(contract: CipherHand, address: string, signer: HardhatEthersSigner, move: number) {
  const encrypted = await fhevm.createEncryptedInput(address, signer.address).add8(move).encrypt();
  const tx = await contract.connect(signer).play(encrypted.handles[0], encrypted.inputProof);
  await tx.wait();
}

async function publicDecrypt8(handle: string): Promise<number> {
  return Number(await fhevm.publicDecryptEuint(FhevmType.euint8, handle));
}

async function publicDecrypt32(handle: string): Promise<number> {
  return Number(await fhevm.publicDecryptEuint(FhevmType.euint32, handle));
}

async function expectPublicDecryptToFail(handle: string, fhevmType: FhevmType) {
  let failed = false;
  try {
    await fhevm.publicDecryptEuint(fhevmType, handle);
  } catch {
    failed = true;
  }
  expect(failed, "public decryption must fail for this handle").to.eq(true);
}

describe("CipherHand", function () {
  this.timeout(900000);

  let signers: Signers;
  let contract: CipherHand;
  let address: string;

  before(async function () {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { deployer: ethSigners[0], alice: ethSigners[1], bob: ethSigners[2] };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn(`This hardhat test suite cannot run on Sepolia Testnet`);
      this.skip();
    }
    ({ contract, address } = await deployFixture());
  });

  it("deploys with no open round, then openRound draws a hidden house move", async function () {
    expect(await contract.isRoundOpen(signers.alice.address)).to.eq(false);
    expect(await contract.currentRoundId(signers.alice.address)).to.eq(0);

    const tx = await contract.connect(signers.alice).openRound();
    await tx.wait();

    expect(await contract.isRoundOpen(signers.alice.address)).to.eq(true);
    expect(await contract.currentRoundId(signers.alice.address)).to.eq(1);

    const houseHandle = await contract.getHouseMoveHandle(signers.alice.address);
    expect(houseHandle).to.not.eq(ethers.ZeroHash);

    // The open round's house move must NOT be readable by anyone yet.
    await expectPublicDecryptToFail(houseHandle, FhevmType.euint8);

    // A second openRound while one is open must revert.
    await expect(contract.connect(signers.alice).openRound()).to.be.revertedWith(
      "CipherHand: round already open",
    );
  });

  it("play() without an open round reverts", async function () {
    const encrypted = await fhevm.createEncryptedInput(address, signers.bob.address).add8(0).encrypt();
    await expect(
      contract.connect(signers.bob).play(encrypted.handles[0], encrypted.inputProof),
    ).to.be.revertedWith("CipherHand: no open round - call openRound() first");
  });

  it("resolves rounds correctly for all 3 player moves and updates the scoreboard", async function () {
    const playerMoves = [0, 1, 2, 0, 1, 2, 2, 1, 0, 2];
    const score: Score = { wins: 0, losses: 0, draws: 0, currentStreak: 0, bestStreak: 0 };

    let tx = await contract.connect(signers.alice).openRound();
    await tx.wait();

    for (let i = 0; i < playerMoves.length; i++) {
      const move = playerMoves[i];
      const roundIdBefore = await contract.currentRoundId(signers.alice.address);
      expect(roundIdBefore).to.eq(i + 1);

      await playMove(contract, address, signers.alice, move);

      // After resolution, the outcome and the house move are public.
      const house = await publicDecrypt8(await contract.getLastHouseMoveHandle(signers.alice.address));
      const outcome = await publicDecrypt8(await contract.getLastOutcomeHandle(signers.alice.address));

      expect(house).to.be.oneOf([0, 1, 2]);
      expect(outcome).to.eq(expectedOutcome(move, house));
      applyOutcome(score, outcome);

      // Rounds auto-advance: the next round is already open with a fresh id.
      expect(await contract.isRoundOpen(signers.alice.address)).to.eq(true);
      expect(await contract.currentRoundId(signers.alice.address)).to.eq(i + 2);
    }

    // Scoreboard (publicly decryptable counters) matches the expected tally.
    const [winsH, lossesH, drawsH, streakH, bestH] = await contract.getScoreboardHandles(signers.alice.address);
    expect(await publicDecrypt32(winsH)).to.eq(score.wins);
    expect(await publicDecrypt32(lossesH)).to.eq(score.losses);
    expect(await publicDecrypt32(drawsH)).to.eq(score.draws);
    expect(await publicDecrypt32(streakH)).to.eq(score.currentStreak);
    expect(await publicDecrypt32(bestH)).to.eq(score.bestStreak);
    expect(score.wins + score.losses + score.draws).to.eq(playerMoves.length);

    console.log(
      `    scoreboard after ${playerMoves.length} rounds: wins=${score.wins} losses=${score.losses} draws=${score.draws} streak=${score.currentStreak} best=${score.bestStreak}`,
    );
  });

  it("the player's move can never be publicly decrypted", async function () {
    let tx = await contract.connect(signers.alice).openRound();
    await tx.wait();

    await playMove(contract, address, signers.alice, 1);

    const playerHandle = await contract.getLastPlayerMoveHandle(signers.alice.address);
    expect(playerHandle).to.not.eq(ethers.ZeroHash);
    await expectPublicDecryptToFail(playerHandle, FhevmType.euint8);

    // ...while the same round's outcome and house move ARE publicly readable.
    const house = await publicDecrypt8(await contract.getLastHouseMoveHandle(signers.alice.address));
    const outcome = await publicDecrypt8(await contract.getLastOutcomeHandle(signers.alice.address));
    expect(outcome).to.eq(expectedOutcome(1, house));
  });

  it("keeps scoreboards independent per player", async function () {
    let tx = await contract.connect(signers.alice).openRound();
    await tx.wait();
    tx = await contract.connect(signers.bob).openRound();
    await tx.wait();

    await playMove(contract, address, signers.alice, 0);
    await playMove(contract, address, signers.alice, 0);
    await playMove(contract, address, signers.bob, 2);

    const total = async (player: string) => {
      const [w, l, d] = await contract.getScoreboardHandles(player);
      return (await publicDecrypt32(w)) + (await publicDecrypt32(l)) + (await publicDecrypt32(d));
    };
    expect(await total(signers.alice.address)).to.eq(2);
    expect(await total(signers.bob.address)).to.eq(1);
  });

  it("house moves are drawn from {0,1,2} and cover all three values over many rounds", async function () {
    let tx = await contract.connect(signers.alice).openRound();
    await tx.wait();

    const seen = new Set<number>();
    const rounds = 30;
    for (let i = 0; i < rounds; i++) {
      await playMove(contract, address, signers.alice, i % 3);
      const house = await publicDecrypt8(await contract.getLastHouseMoveHandle(signers.alice.address));
      expect(house).to.be.oneOf([0, 1, 2]);
      seen.add(house);
    }
    expect(seen.size).to.eq(3);
    console.log(`    house-move distribution probe: ${rounds} rounds, values seen: ${[...seen].sort().join(",")}`);
  });
});
