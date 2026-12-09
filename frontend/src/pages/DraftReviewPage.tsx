import { useEffect, useState } from 'react'
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Col,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Switch,
  Tag,
  Typography,
} from 'antd'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import { approveDraft, createDraft, getLead, scoreLead } from '../api/leads'
import {
  DECISION_LEVEL_OPTIONS,
  TIMELINE_OPTIONS,
  type AuditLogResponse,
  type DecisionLevel,
  type DraftResponse,
  type LeadRequest,
  type LeadStatus,
  type ScoreResponse,
  type Timeline,
} from '../api/types'
import CitationList from '../components/CitationList'
import DraftEditor from '../components/DraftEditor'
import StatusFlow from '../components/StatusFlow'
import TierBadge from '../components/TierBadge'

const { Title, Paragraph, Text } = Typography

/** 线索录入表单字段 */
interface FormValues {
  company: string
  contact: string
  budget: number
  timeline: Timeline
  engagement_count: number
  industry_match: boolean
  decision_level: DecisionLevel
}

/** 状态文案 */
const STATUS_LABELS: Record<LeadStatus, string> = {
  new: 'new（新建）',
  qualified: 'qualified（已确认）',
  proposal: 'proposal（方案阶段）',
  negotiation: 'negotiation（谈判阶段）',
  won: 'won（成交）',
  lost: 'lost（流失）',
}

/** 状态机允许的下一步，与后端 state_machine.VALID_TRANSITIONS 保持一致 */
const NEXT_STATES: Record<LeadStatus, LeadStatus[]> = {
  new: ['qualified'],
  qualified: ['proposal'],
  proposal: ['negotiation'],
  negotiation: ['won', 'lost'],
  won: [],
  lost: [],
}

/** 把未知异常转换为可展示文案（ApiError 中已包含后端 detail） */
function toMessage(error: unknown): string {
  return error instanceof ApiError ? error.detail : '请求失败，请稍后重试'
}

/**
 * 主流程页：录入 -> 评分 -> 生成草稿 -> 人工审核 -> 状态流转。
 * 携带 ?leadId=xxx 时进入跟进模式：回显线索、基本信息只读、目标状态按状态机动态生成。
 */
export default function DraftReviewPage() {
  const { message } = AntdApp.useApp()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [form] = Form.useForm<FormValues>()

  const leadId = searchParams.get('leadId')
  const isExisting = Boolean(leadId)

  const [loadingDetail, setLoadingDetail] = useState(false)
  const [scoring, setScoring] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const [currentStatus, setCurrentStatus] = useState<LeadStatus>('new')
  const [newState, setNewState] = useState<LeadStatus>('qualified')
  const [score, setScore] = useState<ScoreResponse | null>(null)
  const [draft, setDraft] = useState<DraftResponse | null>(null)
  const [editedBody, setEditedBody] = useState('')
  const [reviewer, setReviewer] = useState('')
  const [auditLog, setAuditLog] = useState<AuditLogResponse | null>(null)

  const allowedNextStates = NEXT_STATES[currentStatus]
  const isTerminal = allowedNextStates.length === 0
  const targetStatusOptions = allowedNextStates.map((status) => ({
    value: status,
    label: STATUS_LABELS[status],
  }))

  /** 清空当前流程结果（保留表单） */
  const clearFlowResult = () => {
    setScore(null)
    setDraft(null)
    setAuditLog(null)
    setEditedBody('')
    setReviewer('')
  }

  /** 有 leadId 时拉取详情并回显；无 leadId 时重置为新建模式 */
  useEffect(() => {
    let cancelled = false

    if (!leadId) {
      form.resetFields()
      setCurrentStatus('new')
      setNewState('qualified')
      clearFlowResult()
      return () => {
        cancelled = true
      }
    }

    const loadDetail = async () => {
      setLoadingDetail(true)
      try {
        const detail = await getLead(leadId)
        if (cancelled) {
          return
        }
        form.setFieldsValue({
          company: detail.company,
          contact: detail.contact,
          budget: detail.budget,
          timeline: detail.timeline,
          engagement_count: detail.engagement_count,
          industry_match: detail.industry_match,
          decision_level: detail.decision_level,
        })
        setCurrentStatus(detail.status)
        setNewState(NEXT_STATES[detail.status][0] ?? 'qualified')
        clearFlowResult()
      } catch (error) {
        if (!cancelled) {
          message.error(toMessage(error))
          navigate('/')
        }
      } finally {
        if (!cancelled) {
          setLoadingDetail(false)
        }
      }
    }

    void loadDetail()
    return () => {
      cancelled = true
    }
    // 仅在 leadId 变化时重新加载；message / navigate 为稳定引用
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leadId, form])

  /** 组装请求体：跟进模式必须携带 lead_id，让后端复用同一线索 */
  const buildPayload = (values: FormValues): LeadRequest => ({
    ...values,
    lead_id: leadId ?? undefined,
  })

  /** 仅评分：不生成草稿，用于单独演示评分环节 */
  const handleScore = async () => {
    const values = await form.validateFields().catch(() => null)
    if (!values) {
      return
    }

    setScoring(true)
    try {
      const result = await scoreLead(buildPayload(values))
      setScore(result)
      message.success(`评分完成：${result.score} 分（${result.tier.toUpperCase()}）`)
    } catch (error) {
      message.error(toMessage(error))
    } finally {
      setScoring(false)
    }
  }

  /** 生成草稿：422 时把后端拦截原因直接展示出来 */
  const handleGenerate = async () => {
    const values = await form.validateFields().catch(() => null)
    if (!values) {
      return
    }

    setGenerating(true)
    try {
      const payload = buildPayload(values)
      const [scoreResult, draftResult] = await Promise.all([
        scoreLead(payload),
        createDraft(payload),
      ])
      setScore(scoreResult)
      setDraft(draftResult)
      setEditedBody(draftResult.email_body)
      setAuditLog(null)
      message.success('邮件草稿生成成功')
    } catch (error) {
      // 引用校验失败（422）等业务异常：清空旧草稿，避免误审核
      setScore(null)
      setDraft(null)
      message.error(toMessage(error))
    } finally {
      setGenerating(false)
    }
  }

  /** 提交审核：成功后在提示与结果卡片中展示审计日志 */
  const handleApprove = async () => {
    if (!draft || isTerminal) {
      return
    }

    const trimmedReviewer = reviewer.trim()
    if (!trimmedReviewer) {
      message.warning('请先填写审核人')
      return
    }

    setSubmitting(true)
    try {
      const log = await approveDraft({
        lead_id: draft.lead_id,
        draft: {
          email_body: editedBody,
          citations: draft.citations,
        },
        new_state: newState,
        reviewer: trimmedReviewer,
      })

      message.success(
        `审核通过：${log.previous_status} → ${log.new_status}｜审核人：${log.reviewer}｜引用校验：${log.citation_check_result}｜${new Date(log.timestamp).toLocaleString()}`,
      )

      // 保留审计日志用于展示状态流转，清空草稿避免重复审核
      setAuditLog(log)
      setCurrentStatus(log.new_status)
      setNewState(NEXT_STATES[log.new_status][0] ?? 'qualified')
      setDraft(null)
      setScore(null)
      setEditedBody('')
      setReviewer('')
    } catch (error) {
      // 非法状态迁移（400）、引用校验失败（422）均在此展示
      message.error(toMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{ padding: '24px 0' }}>
      <Title level={2}>邮件草稿生成与人工审核</Title>
      <Paragraph type="secondary">
        完整闭环：录入线索 → 确定性评分 → 生成带引用的草稿 → 人工审核门禁 → 状态机流转。
      </Paragraph>

      {isExisting && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={`正在跟进线索 ${leadId}（当前状态：${STATUS_LABELS[currentStatus]}），基本信息为只读。`}
        />
      )}

      <Card title="线索信息" loading={loadingDetail}>
        <Form
          form={form}
          layout="vertical"
          disabled={isExisting}
          initialValues={{
            budget: 30000,
            timeline: '1 month',
            engagement_count: 3,
            industry_match: true,
            decision_level: 'Manager',
          }}
        >
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="company"
                label="公司名称"
                rules={[{ required: true, message: '请输入公司名称' }]}
              >
                <Input placeholder="如：Acme 科技有限公司" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="contact"
                label="联系人"
                rules={[{ required: true, message: '请输入联系人' }]}
              >
                <Input placeholder="如：张伟" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="budget"
                label="预算金额"
                rules={[{ required: true, message: '请输入预算金额' }]}
              >
                <InputNumber min={0} style={{ width: '100%' }} addonBefore="¥" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="timeline"
                label="采购时间线"
                rules={[{ required: true, message: '请选择采购时间线' }]}
              >
                <Select
                  options={TIMELINE_OPTIONS.map((value) => ({
                    value,
                    label: value,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="engagement_count"
                label="互动次数"
                rules={[{ required: true, message: '请输入互动次数' }]}
              >
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="decision_level"
                label="决策层级"
                rules={[{ required: true, message: '请选择决策层级' }]}
              >
                <Select
                  options={DECISION_LEVEL_OPTIONS.map((value) => ({
                    value,
                    label: value,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="industry_match"
                label="行业是否匹配"
                valuePropName="checked"
              >
                <Switch checkedChildren="匹配" unCheckedChildren="不匹配" />
              </Form.Item>
            </Col>
          </Row>

          <Space wrap>
            <Button
              loading={scoring}
              disabled={isTerminal || loadingDetail}
              onClick={handleScore}
            >
              仅评分
            </Button>
            <Button
              type="primary"
              loading={generating}
              disabled={isTerminal || loadingDetail}
              onClick={handleGenerate}
            >
              生成邮件
            </Button>
          </Space>

          {isTerminal && (
            <Alert
              type="info"
              showIcon
              style={{ marginTop: 16 }}
              message={`该线索已进入终态（${currentStatus}），流程已结束。`}
            />
          )}

          {score && !draft && (
            <Space size="small" style={{ marginTop: 16 }}>
              <TierBadge tier={score.tier} score={score.score} />
              <Text type="secondary">评分结果（尚未生成草稿）</Text>
            </Space>
          )}
        </Form>
      </Card>

      {draft && score && (
        <>
          <Card
            title="草稿预览"
            style={{ marginTop: 16 }}
            extra={
              <Space size="small">
                <TierBadge tier={score.tier} score={score.score} />
                <Tag>lead_id: {draft.lead_id}</Tag>
              </Space>
            }
          >
            <Space direction="vertical" size="small" style={{ width: '100%' }}>
              <Text strong>邮件正文</Text>
              <DraftEditor value={editedBody} onChange={setEditedBody} />
              <CitationList citations={draft.citations} />
            </Space>
          </Card>

          <Card title="人工审核" style={{ marginTop: 16 }}>
            <Row gutter={16}>
              <Col span={12}>
                <Space direction="vertical" size="small" style={{ width: '100%' }}>
                  <Text strong>审核人</Text>
                  <Input
                    value={reviewer}
                    onChange={(event) => setReviewer(event.target.value)}
                    placeholder="请输入审核人姓名"
                  />
                </Space>
              </Col>
              <Col span={12}>
                <Space direction="vertical" size="small" style={{ width: '100%' }}>
                  <Text strong>
                    目标状态（当前 {STATUS_LABELS[currentStatus]}）
                  </Text>
                  <Select
                    style={{ width: '100%' }}
                    value={isTerminal ? undefined : newState}
                    onChange={(value: LeadStatus) => setNewState(value)}
                    options={targetStatusOptions}
                    disabled={isTerminal}
                    placeholder="流程已结束"
                  />
                </Space>
              </Col>
            </Row>

            <Button
              type="primary"
              loading={submitting}
              disabled={isTerminal}
              onClick={handleApprove}
              style={{ marginTop: 16 }}
            >
              提交审核
            </Button>
          </Card>
        </>
      )}

      {auditLog && (
        <Card title="审核完成 · 状态流转" style={{ marginTop: 16 }}>
          <StatusFlow status={auditLog.new_status} />

          <Descriptions
            size="small"
            column={2}
            style={{ marginTop: 24 }}
            items={[
              { key: 'lead_id', label: '线索 ID', children: auditLog.lead_id },
              { key: 'reviewer', label: '审核人', children: auditLog.reviewer },
              {
                key: 'transition',
                label: '状态迁移',
                children: `${auditLog.previous_status} → ${auditLog.new_status}`,
              },
              {
                key: 'citation',
                label: '引用校验',
                children: auditLog.citation_check_result,
              },
              {
                key: 'time',
                label: '审核时间',
                children: new Date(auditLog.timestamp).toLocaleString(),
              },
            ]}
          />

          <Space style={{ marginTop: 16 }}>
            <Button onClick={() => navigate('/review')}>新建线索</Button>
            <Button type="primary" onClick={() => navigate('/')}>
              查看线索列表
            </Button>
          </Space>
        </Card>
      )}
    </div>
  )
}
