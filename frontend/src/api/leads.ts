/**
 * 后端 5 个业务接口的封装。
 * 页面层只调用这里的函数，不直接使用 axios。
 */

import client from './client'
import type {
  ApproveRequest,
  AuditLogResponse,
  DraftResponse,
  LeadDetail,
  LeadQuery,
  LeadRequest,
  LeadSummary,
  ScoreResponse,
  StatusResponse,
} from './types'

/** GET /leads —— 按状态与关键字过滤线索列表，参数由后端执行查询 */
export async function listLeads(query: LeadQuery = {}): Promise<LeadSummary[]> {
  const { data } = await client.get<LeadSummary[]>('/leads', { params: query })
  return data
}

/** POST /leads/score —— 线索评分（无副作用） */
export async function scoreLead(payload: LeadRequest): Promise<ScoreResponse> {
  const { data } = await client.post<ScoreResponse>('/leads/score', payload)
  return data
}

/** POST /leads/draft —— 生成邮件草稿；引用校验失败时抛出 status=422 的 ApiError */
export async function createDraft(payload: LeadRequest): Promise<DraftResponse> {
  const { data } = await client.post<DraftResponse>('/leads/draft', payload)
  return data
}

/** POST /leads/approve —— 人工审核门禁；非法状态迁移抛出 status=400 的 ApiError */
export async function approveDraft(
  payload: ApproveRequest,
): Promise<AuditLogResponse> {
  const { data } = await client.post<AuditLogResponse>('/leads/approve', payload)
  return data
}

/** GET /leads/{lead_id} —— 获取单条线索详情 */
export async function getLead(leadId: string): Promise<LeadDetail> {
  const { data } = await client.get<LeadDetail>(
    `/leads/${encodeURIComponent(leadId)}`,
  )
  return data
}

/** GET /leads/{lead_id}/status —— 查询单个线索当前状态 */
export async function getLeadStatus(leadId: string): Promise<StatusResponse> {
  const { data } = await client.get<StatusResponse>(
    `/leads/${encodeURIComponent(leadId)}/status`,
  )
  return data
}
