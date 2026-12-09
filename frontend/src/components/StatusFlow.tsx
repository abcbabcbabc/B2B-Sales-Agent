import { Steps } from 'antd'
import type { LeadStatus } from '../api/types'

/** 状态在流程中的位置：won / lost 都落在最后一步（成交/流失） */
const STATUS_INDEX: Record<LeadStatus, number> = {
  new: 0,
  qualified: 1,
  proposal: 2,
  negotiation: 3,
  won: 4,
  lost: 4,
}

interface StatusFlowProps {
  status: LeadStatus
}

/** 线索状态流转步骤条：new -> qualified -> proposal -> negotiation -> won / lost */
export default function StatusFlow({ status }: StatusFlowProps) {
  const isLost = status === 'lost'
  const isWon = status === 'won'

  const items = [
    { title: '新建', description: 'new' },
    { title: '已确认', description: 'qualified' },
    { title: '方案', description: 'proposal' },
    { title: '谈判', description: 'negotiation' },
    isLost
      ? { title: '流失', description: 'lost' }
      : { title: '成交', description: 'won' },
  ]

  return (
    <Steps
      size="small"
      current={STATUS_INDEX[status]}
      status={isLost ? 'error' : isWon ? 'finish' : 'process'}
      items={items}
    />
  )
}
