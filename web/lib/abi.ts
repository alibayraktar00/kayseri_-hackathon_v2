// Web'in ihtiyaç duyduğu fonksiyonlar, contracts/src/OradakiAdam.sol'den elle çıkarıldı.
// Kişi A docs/abi/OradakiAdam.json'u push edince imzalar onunla karşılaştırılmalı.
import { parseAbi } from "viem";

export const oradakiAdamAbi = parseAbi([
  "function witnessStake() view returns (uint96)",
  "function currentReward(uint256 taskId) view returns (uint96)",
  "function acceptTask(uint256 taskId)",
  "function submitReport(uint256 taskId, bytes32 contentHash)",
  "function reclaimUnverified(uint256 taskId)",
  "function reputationOf(address who) view returns (uint32 approved, uint32 rejected)",
  "event TaskAccepted(uint256 indexed taskId, address indexed witness, uint96 lockedReward, uint96 stake)",
]);

export const erc20Abi = parseAbi([
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function balanceOf(address who) view returns (uint256)",
]);
