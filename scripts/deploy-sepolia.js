/*
 * CipherHand — Sepolia deployment script.
 *
 * Deploys contracts/CipherHand.sol to Ethereum Sepolia (chainId 11155111)
 * using ONLY the hub wallet. The hub key is read at runtime from
 * ~/workspace/elysium-work/wallet.json (outside this repo — never committed).
 *
 * Safety rails:
 * - Refuses to run unless the wallet address in wallet.json is exactly the
 *   hub address 0x688485685188d6A2982E52582D15eF1E7C0DcaC5 and the private
 *   key in the file derives that same address.
 * - Asserts the RPC network is Sepolia (11155111) before anything is sent.
 * - If the hub balance is 0, it prints the funding blocker and exits WITHOUT
 *   sending anything (no faucet is used by this script, ever).
 *
 * Usage:  npx hardhat run scripts/deploy-sepolia.js
 * (Compiles first via hardhat; the script talks to Sepolia through its own
 * provider, so no --network flag is needed.)
 */

const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { ethers } = require("ethers");

const HUB_ADDRESS = "0x688485685188d6A2982E52582D15eF1E7C0DcaC5";
const SEPOLIA_CHAIN_ID = 11155111n;
const SEPOLIA_RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const WALLET_FILE = path.resolve(__dirname, "../../../../elysium-work/wallet.json");

async function main() {
  if (!fs.existsSync(WALLET_FILE)) {
    throw new Error(`Hub wallet file not found at ${WALLET_FILE}`);
  }
  const walletData = JSON.parse(fs.readFileSync(WALLET_FILE, "utf8"));
  if (!walletData.address || walletData.address.toLowerCase() !== HUB_ADDRESS.toLowerCase()) {
    throw new Error(`wallet.json address is not the hub address (${HUB_ADDRESS}). Refusing to deploy.`);
  }
  if (!walletData.private_key) {
    throw new Error("wallet.json has no private_key field. Refusing to deploy.");
  }

  const provider = new ethers.JsonRpcProvider(SEPOLIA_RPC);
  const network = await provider.getNetwork();
  if (network.chainId !== SEPOLIA_CHAIN_ID) {
    throw new Error(`RPC network chainId is ${network.chainId}, expected ${SEPOLIA_CHAIN_ID} (Sepolia). Aborting.`);
  }

  const wallet = new ethers.Wallet(walletData.private_key, provider);
  if (wallet.address.toLowerCase() !== HUB_ADDRESS.toLowerCase()) {
    throw new Error(`Derived address ${wallet.address} does not match hub ${HUB_ADDRESS}. Refusing to deploy.`);
  }

  const balance = await provider.getBalance(wallet.address);
  console.log(`Deployer (hub): ${wallet.address}`);
  console.log(`Network: Sepolia (${network.chainId})`);
  console.log(`Balance: ${ethers.formatEther(balance)} ETH`);
  if (balance === 0n) {
    console.log(
      [
        "",
        "BLOCKED: hub holds 0 Sepolia ETH, so the deployment transaction cannot be sent.",
        "No faucet was used (all Sepolia faucets available to this setup are captcha- or",
        "account-gated). Fund the hub address above with Sepolia test ETH and re-run:",
        "  npx hardhat run scripts/deploy-sepolia.js",
      ].join("\n"),
    );
    return;
  }

  const artifact = await hre.artifacts.readArtifact("CipherHand");
  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, wallet);
  const contract = await factory.deploy();
  await contract.waitForDeployment();
  const address = await contract.getAddress();
  console.log(`CipherHand deployed to Sepolia: ${address}`);
  console.log(`Tx: ${contract.deploymentTransaction()?.hash}`);

  // Record the deployment (gitignored) and wire the frontend config.
  const deploymentsDir = path.resolve(__dirname, "../deployments");
  fs.mkdirSync(deploymentsDir, { recursive: true });
  fs.writeFileSync(
    path.join(deploymentsDir, "sepolia.json"),
    JSON.stringify({ network: "sepolia", chainId: 11155111, address, deployer: wallet.address }, null, 2),
  );

  const configPath = path.resolve(__dirname, "../docs/config.js");
  if (fs.existsSync(configPath)) {
    const cfg = fs.readFileSync(configPath, "utf8");
    const updated = cfg.replace(/contractAddress:\s*"0x[0-9a-fA-F]{40}"/, `contractAddress: "${address}"`);
    fs.writeFileSync(configPath, updated);
    console.log(`docs/config.js updated with the deployed address.`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
