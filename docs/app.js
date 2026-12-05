// CipherHand frontend — vanilla JS, ethers v6 + @zama-fhe/relayer-sdk (CDN).
//
// Flow: connect wallet (Sepolia) → make sure a round is open (the contract
// draws the house move as a ciphertext) → encrypt the chosen move in the
// browser → play() → publicDecrypt the outcome + house-move handles →
// render the result and the public scoreboard.
//
// Everything wallet/FHE related is initialised lazily on user action, so the
// page itself renders cleanly with no wallet present.

(function () {
  "use strict";

  const CFG = window.CIPHERHAND_CONFIG || {};
  const MOVES = ["Rock", "Paper", "Scissors"];
  const MOVE_ICONS = ["🪨", "✋", "✌️"];
  const ZERO = "0x0000000000000000000000000000000000000000";

  const $ = (id) => document.getElementById(id);
  const statusEl = $("status");
  const resultEl = $("result");
  const connectBtn = $("connectBtn");
  const moveBtns = Array.from(document.querySelectorAll(".move"));

  let provider = null;
  let signer = null;
  let playerAddress = null;
  let contract = null;
  let fheInstance = null;
  let busy = false;

  function setStatus(msg) {
    statusEl.textContent = msg;
  }

  function setMovesEnabled(enabled) {
    moveBtns.forEach((b) => (b.disabled = !enabled || busy));
  }

  function contractDeployed() {
    return CFG.contractAddress && CFG.contractAddress.toLowerCase() !== ZERO;
  }

  if (contractDeployed()) {
    $("contractBadge").textContent = CFG.contractAddress.slice(0, 6) + "…" + CFG.contractAddress.slice(-4);
  }

  async function initFhe() {
    if (fheInstance) return fheInstance;
    if (!window.relayerSDK) {
      throw new Error("Zama relayer SDK failed to load (check your connection and reload).");
    }
    await window.relayerSDK.initSDK();
    fheInstance = await window.relayerSDK.createInstance({
      ...window.relayerSDK.SepoliaConfig,
      network: window.ethereum,
    });
    return fheInstance;
  }

  async function connect() {
    try {
      if (!window.ethereum) {
        setStatus("No wallet found. Install MetaMask (or another injected wallet) and reload.");
        return;
      }
      if (!contractDeployed()) {
        setStatus("The CipherHand contract is not deployed to Sepolia yet — see the repo README for status.");
        return;
      }
      setStatus("Connecting wallet…");
      provider = new ethers.BrowserProvider(window.ethereum);
      const network = await provider.getNetwork();
      if (Number(network.chainId) !== CFG.chainId) {
        await window.ethereum.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: "0x" + CFG.chainId.toString(16) }],
        });
        provider = new ethers.BrowserProvider(window.ethereum);
      }
      signer = await provider.getSigner();
      playerAddress = await signer.getAddress();
      contract = new ethers.Contract(CFG.contractAddress, CFG.abi, signer);

      setStatus("Initialising the FHE relayer (this can take a few seconds)…");
      await initFhe();

      connectBtn.disabled = true;
      connectBtn.textContent = "Connected: " + playerAddress.slice(0, 6) + "…" + playerAddress.slice(-4);
      setMovesEnabled(true);
      setStatus("Connected. The house move for this round is already sealed on-chain — pick your move.");
      await refreshScoreboard();
    } catch (err) {
      console.error(err);
      setStatus("Connect failed: " + (err && err.message ? err.message : err));
    }
  }

  async function ensureRoundOpen() {
    const open = await contract.isRoundOpen(playerAddress);
    if (!open) {
      setStatus("Opening a round — the house move is being drawn on-chain as a ciphertext…");
      const tx = await contract.openRound();
      await tx.wait();
    }
  }

  async function publicDecryptValues(handles) {
    const res = await fheInstance.publicDecrypt(handles);
    return res.clearValues || {};
  }

  async function refreshScoreboard() {
    try {
      const round = await contract.currentRoundId(playerAddress);
      $("sbRound").textContent = round.toString();
      const handles = await contract.getScoreboardHandles(playerAddress);
      if (handles.some((h) => h === ethers.ZeroHash)) return; // no games played yet
      const values = await publicDecryptValues(handles.slice());
      const nums = handles.map((h) => {
        const v = values[h];
        return v === undefined ? "–" : v.toString();
      });
      $("sbWins").textContent = nums[0];
      $("sbLosses").textContent = nums[1];
      $("sbDraws").textContent = nums[2];
      $("sbStreak").textContent = nums[3];
      $("sbBest").textContent = nums[4];
    } catch (err) {
      console.warn("scoreboard refresh failed", err);
    }
  }

  async function play(move) {
    if (busy || !contract) return;
    busy = true;
    setMovesEnabled(false);
    try {
      await ensureRoundOpen();

      setStatus("Encrypting your move in your browser — it never leaves your device in plaintext…");
      const fhe = await initFhe();
      const encrypted = fhe.createEncryptedInput(CFG.contractAddress, playerAddress);
      encrypted.add8(move);
      const { handles, inputProof } = await encrypted.encrypt();

      setStatus("Submitting your sealed move and resolving the round on ciphertexts…");
      const tx = await contract.play(handles[0], inputProof);
      await tx.wait();

      const outcomeHandle = await contract.getLastOutcomeHandle(playerAddress);
      const houseHandle = await contract.getLastHouseMoveHandle(playerAddress);
      const values = await publicDecryptValues([outcomeHandle, houseHandle]);
      const outcome = Number(values[outcomeHandle]);
      const houseMove = Number(values[houseHandle]);

      let cls, headline;
      if (outcome === 1) {
        cls = "win";
        headline = "YOU WIN 🎉";
      } else if (outcome === 2) {
        cls = "lose";
        headline = "HOUSE WINS";
      } else {
        cls = "draw";
        headline = "DRAW";
      }
      resultEl.innerHTML =
        '<span class="big ' + cls + '">' + headline + "</span>" +
        "You played <b>" + MOVE_ICONS[move] + " " + MOVES[move] + "</b> · " +
        "House played <b>" + MOVE_ICONS[houseMove] + " " + MOVES[houseMove] + "</b> " +
        "(revealed only after the round — audit it on-chain).<br/>Your move was never revealed to anyone.";

      setStatus("Round resolved. A fresh house move is already sealed for the next round.");
      await refreshScoreboard();
    } catch (err) {
      console.error(err);
      setStatus("Play failed: " + (err && err.message ? err.message : err));
    } finally {
      busy = false;
      setMovesEnabled(true);
    }
  }

  connectBtn.addEventListener("click", connect);
  moveBtns.forEach((b) => b.addEventListener("click", () => play(Number(b.dataset.move))));
})();
