// CipherHand frontend configuration.
// The deploy script (scripts/deploy-sepolia.js) rewrites contractAddress
// automatically after a successful Sepolia deployment.
window.CIPHERHAND_CONFIG = {
  // Placeholder until the Sepolia deployment is funded and executed.
  contractAddress: "0x0000000000000000000000000000000000000000",
  chainId: 11155111, // Ethereum Sepolia
  chainName: "Sepolia",
  rpcUrl: "https://ethereum-sepolia-rpc.publicnode.com",
  abi: [
    "function openRound()",
    "function play(bytes32 inputMove, bytes inputProof)",
    "function isRoundOpen(address player) view returns (bool)",
    "function currentRoundId(address player) view returns (uint256)",
    "function getLastHouseMoveHandle(address player) view returns (bytes32)",
    "function getLastPlayerMoveHandle(address player) view returns (bytes32)",
    "function getLastOutcomeHandle(address player) view returns (bytes32)",
    "function getScoreboardHandles(address player) view returns (bytes32, bytes32, bytes32, bytes32, bytes32)",
  ],
};
