// Kontrattaki currentReward() ile birebir aynı formül (docs/arayuz.md §1).
import type { Task } from "./types";

export function rewardAt(
  task: Pick<Task, "startReward" | "rewardStepPerBlock" | "maxReward" | "startBlock">,
  block: number,
): bigint {
  const start = BigInt(task.startReward);
  const step = BigInt(task.rewardStepPerBlock);
  const max = BigInt(task.maxReward);
  const elapsed = BigInt(Math.max(0, block - task.startBlock));
  const r = start + step * elapsed;
  return r > max ? max : r;
}
