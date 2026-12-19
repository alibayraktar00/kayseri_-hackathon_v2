"use client";

import { useBlock } from "@/lib/hooks";
import { usdc } from "@/lib/format";
import { rewardAt } from "@/lib/reward";
import type { Task } from "@/lib/types";

/** Her blokta (~0,3 sn) artan görev ödülü. Kabul anında kontrat bu değeri kilitler. */
export function RewardTicker({ task }: { task: Task }) {
  const block = useBlock() ?? task.currentBlock;
  const reward = rewardAt(task, block);
  const max = BigInt(task.maxReward);
  const start = BigInt(task.startReward);
  const pct = max === start ? 100 : Number(((reward - start) * 100n) / (max - start));
  const atMax = reward >= max;

  return (
    <div className="ticker">
      <div className="ticker-label">Reward right now</div>
      <div className="ticker-value">
        {usdc(reward, 4)} <span className="unit">USDC</span>
      </div>
      <div className="bar">
        <div className="bar-fill" style={{ width: `${pct}%` }} />
      </div>
      <div className="ticker-meta">
        <span>block #{block.toLocaleString("en-US")}</span>
        <span>
          {atMax ? "at max" : `+${usdc(task.rewardStepPerBlock, 4)} every block`} · max {usdc(task.maxReward)}
        </span>
      </div>
    </div>
  );
}
