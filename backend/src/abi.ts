// OradakiAdam ABI'si, viem'in tip cikarimi icin insan-okur bicimde.
// Kaynak: docs/abi/OradakiAdam.json. test/abi.test.ts ikisinin ayni oldugunu kontrol eder.
import { parseAbi } from "viem";

export const oradakiAdamAbi = parseAbi([
  "struct Task { address asker; bytes32 locationId; uint96 startReward; uint96 rewardStepPerBlock; uint96 maxReward; uint64 startBlock; uint64 deadline; uint8 witnessesNeeded; uint8 activeCount; uint8 approvedCount; bool closed; uint256 escrow; uint256 reserved; uint256 bonusPool; string question; }",
  "function getTask(uint256 taskId) view returns (Task)",
  "function reports(uint256, address) view returns (bytes32 contentHash, uint96 lockedReward, uint96 stake, uint64 submittedAt, uint8 status)",
  "function reputationOf(address who) view returns (uint32 approved, uint32 rejected)",
  "function currentReward(uint256 taskId) view returns (uint96)",
  "function witnessStake() view returns (uint96)",
  "function nextTaskId() view returns (uint256)",
  "function verifier() view returns (address)",
  "function createTask(bytes32 locationId, string question, uint96 startReward, uint96 rewardStepPerBlock, uint96 maxReward, uint8 witnessesNeeded, uint64 durationSeconds) returns (uint256 taskId)",
  "function acceptTask(uint256 taskId)",
  "function submitReport(uint256 taskId, bytes32 contentHash)",
  "function verifyReport(uint256 taskId, address witness, bool approved)",
  "function refund(uint256 taskId)",
  "event TaskCreated(uint256 indexed taskId, address indexed asker, bytes32 indexed locationId, string question)",
  "event TaskPricing(uint256 indexed taskId, uint96 startReward, uint96 rewardStepPerBlock, uint96 maxReward, uint8 witnessesNeeded, uint64 deadline)",
  "event TaskAccepted(uint256 indexed taskId, address indexed witness, uint96 lockedReward, uint96 stake)",
  "event ReportSubmitted(uint256 indexed taskId, address indexed witness, bytes32 contentHash)",
  "event ReportApproved(uint256 indexed taskId, address indexed witness, uint256 paidToWitness, uint256 fee)",
  "event StakeSlashed(uint256 indexed taskId, address indexed witness, uint256 toTreasury, uint256 toHonestWitnesses)",
  "event BonusPaid(uint256 indexed taskId, address indexed to, uint256 amount)",
  "event StakeReclaimed(uint256 indexed taskId, address indexed witness, uint256 amount)",
  "event TaskClosed(uint256 indexed taskId, uint256 refundedToAsker)",
]);

export const erc20Abi = parseAbi([
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function balanceOf(address who) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
]);
