import { Tag, Tooltip } from 'antd'
import type { Tier } from '../api/types'

/** 分级 -> 颜色与文案映射，与后端 scoring.py 的分级标准对应 */
const TIER_META: Record<Tier, { color: string; label: string }> = {
  hot: { color: 'red', label: '高意向' },
  warm: { color: 'orange', label: '中意向' },
  cold: { color: 'default', label: '低意向' },
}

/** 分级阈值说明，与后端 >=80 hot / 40-79 warm / <40 cold 保持一致 */
const TIER_RULE = 'hot ≥ 80 分；warm 40-79 分；cold < 40 分'

interface TierBadgeProps {
  tier: Tier
  /** 可选总分；传入后徽章同时展示分数 */
  score?: number
}

/** 评分分级徽章：展示 HOT / WARM / COLD 及可选总分 */
export default function TierBadge({ tier, score }: TierBadgeProps) {
  const meta = TIER_META[tier]
  const text =
    score === undefined
      ? `${tier.toUpperCase()} · ${meta.label}`
      : `${tier.toUpperCase()} · ${meta.label} · ${score} 分`

  return (
    <Tooltip title={`评分分级规则：${TIER_RULE}`}>
      <Tag color={meta.color} style={{ marginInlineEnd: 0 }}>
        {text}
      </Tag>
    </Tooltip>
  )
}
