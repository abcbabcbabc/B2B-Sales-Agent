/**
 * 与后端 src/api.py 中 Pydantic 模型一一对应的类型定义。
 * 后端字段变更时只需修改本文件。
 */

/** 线索状态：与 state_machine.VALID_TRANSITIONS 保持一致 */
export type LeadStatus =
  | 'new'
  | 'qualified'
  | 'proposal'
  | 'negotiation'
  | 'won'
  | 'lost'

/** 评分分级：与 scoring.py 的分级标准保持一致 */
export type Tier = 'hot' | 'warm' | 'cold'

/**
 * 采购时间线可选值。
 * 后端按精确字符串查表评分，必须使用这些字面量。
 */
export const TIMELINE_OPTIONS = [
  'Immediate',
  '1 month',
  '3 months',
  '6 months+',
] as const

export type Timeline = (typeof TIMELINE_OPTIONS)[number]

/**
 * 决策层级可选值。
 * 后端按精确字符串查表评分，必须使用这些字面量。
 */
export const DECISION_LEVEL_OPTIONS = ['C-level', 'VP', 'Manager'] as const

export type DecisionLevel = (typeof DECISION_LEVEL_OPTIONS)[number]

/** 线索请求体（/leads/score、/leads/draft 共用） */
export interface LeadRequest {
  /** 线索 ID；不传则由后端新建 */
  lead_id?: string | null
  company: string
  contact: string
  budget: number
  timeline: Timeline
  engagement_count: number
  industry_match: boolean
  decision_level: DecisionLevel
}

/** POST /leads/score 响应 */
export interface ScoreResponse {
  score: number
  tier: Tier
}

/** POST /leads/draft 响应 */
export interface DraftResponse {
  lead_id: string
  email_body: string
  citations: string[]
}

/** 审核时提交的草稿内容 */
export interface DraftPayload {
  email_body: string
  citations: string[]
}

/** POST /leads/approve 请求 */
export interface ApproveRequest {
  lead_id: string
  draft: DraftPayload
  /** 目标状态，必须符合状态机合法流转 */
  new_state: LeadStatus
  reviewer: string
}

/** POST /leads/approve 响应：审计日志 */
export interface AuditLogResponse {
  reviewer: string
  timestamp: string
  lead_id: string
  original_draft: string
  final_draft: string
  previous_status: LeadStatus
  new_status: LeadStatus
  citation_check_result: string
}

/** GET /leads/{lead_id}/status 响应 */
export interface StatusResponse {
  lead_id: string
  status: LeadStatus
}

/** GET /leads 查询参数：状态精确过滤 + 关键字模糊搜索 */
export interface LeadQuery {
  status?: LeadStatus
  keyword?: string
}

/** GET /leads 列表项 */
export interface LeadSummary {
  lead_id: string
  company: string
  contact: string
  status: LeadStatus
  score: number
  tier: Tier
}

/** GET /leads/{lead_id} 线索详情，用于跟进页面回显 */
export interface LeadDetail {
  lead_id: string
  company: string
  contact: string
  budget: number
  timeline: Timeline
  engagement_count: number
  industry_match: boolean
  decision_level: DecisionLevel
  status: LeadStatus
}
