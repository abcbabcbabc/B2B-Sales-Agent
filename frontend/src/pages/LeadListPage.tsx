import { useCallback, useEffect, useState } from 'react'
import {
  App as AntdApp,
  Button,
  Card,
  Input,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useNavigate } from 'react-router-dom'
import { ApiError } from '../api/client'
import { listLeads } from '../api/leads'
import type { LeadStatus, LeadSummary } from '../api/types'
import StatusFlow from '../components/StatusFlow'
import TierBadge from '../components/TierBadge'

const { Title, Paragraph } = Typography

/** 状态 -> 标签文案与颜色 */
const STATUS_META: Record<LeadStatus, { color: string; label: string }> = {
  new: { color: 'default', label: '新建' },
  qualified: { color: 'blue', label: '已确认' },
  proposal: { color: 'geekblue', label: '方案' },
  negotiation: { color: 'orange', label: '谈判' },
  won: { color: 'green', label: '成交' },
  lost: { color: 'red', label: '流失' },
}

/** 状态筛选选项：全部 + 各状态 */
const STATUS_OPTIONS: { value: LeadStatus | 'all'; label: string }[] = [
  { value: 'all', label: '全部状态' },
  ...(Object.keys(STATUS_META) as LeadStatus[]).map((status) => ({
    value: status,
    label: STATUS_META[status].label,
  })),
]

/** 线索列表：展示全部已登记线索及实时评分，可展开查看状态流转 */
export default function LeadListPage() {
  const { message } = AntdApp.useApp()
  const navigate = useNavigate()

  const [leads, setLeads] = useState<LeadSummary[]>([])
  const [loading, setLoading] = useState(false)
  /** 搜索框当前输入值 */
  const [keyword, setKeyword] = useState('')
  /** 实际提交给后端的搜索词（输入停顿 400ms 后生效） */
  const [appliedKeyword, setAppliedKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState<LeadStatus | 'all'>('all')

  /** 输入防抖，避免每次按键都请求后端 */
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAppliedKeyword(keyword.trim())
    }, 400)
    return () => window.clearTimeout(timer)
  }, [keyword])

  const loadLeads = useCallback(async () => {
    setLoading(true)
    try {
      setLeads(
        await listLeads({
          status: statusFilter === 'all' ? undefined : statusFilter,
          keyword: appliedKeyword || undefined,
        }),
      )
    } catch (error) {
      message.error(error instanceof ApiError ? error.detail : '加载线索列表失败')
    } finally {
      setLoading(false)
    }
  }, [message, statusFilter, appliedKeyword])

  useEffect(() => {
    void loadLeads()
  }, [loadLeads])

  const columns: ColumnsType<LeadSummary> = [
    {
      title: '公司',
      dataIndex: 'company',
      key: 'company',
    },
    {
      title: '联系人',
      dataIndex: 'contact',
      key: 'contact',
      width: 140,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (status: LeadStatus) => (
        <Tag color={STATUS_META[status].color}>{STATUS_META[status].label}</Tag>
      ),
    },
    {
      title: '评分',
      dataIndex: 'score',
      key: 'score',
      width: 100,
    },
    {
      title: '分级',
      dataIndex: 'tier',
      key: 'tier',
      width: 160,
      render: (tier: LeadSummary['tier']) => <TierBadge tier={tier} />,
    },
    {
      title: '操作',
      key: 'action',
      width: 150,
      render: (_, record) =>
        record.status === 'won' || record.status === 'lost' ? (
          <Typography.Text type="secondary">已结束</Typography.Text>
        ) : (
          <Button
            type="link"
            onClick={() => navigate(`/review?leadId=${record.lead_id}`)}
          >
            继续跟进/审核
          </Button>
        ),
    },
  ]

  return (
    <div style={{ padding: '24px 0' }}>
      <Title level={2}>线索列表</Title>
      <Paragraph type="secondary">
        评分由确定性引擎实时计算。展开任意一行可查看状态机流转进度。
      </Paragraph>

      <Card>
        <Space style={{ marginBottom: 16 }} wrap>
          <Button loading={loading} onClick={loadLeads}>
            刷新
          </Button>
          <Button type="primary" onClick={() => navigate('/review')}>
            生成草稿 / 审核
          </Button>
          <Select<LeadStatus | 'all'>
            value={statusFilter}
            onChange={setStatusFilter}
            options={STATUS_OPTIONS}
            style={{ width: 140 }}
          />
          <Input.Search
            value={keyword}
            allowClear
            placeholder="搜索公司 / 联系人 / 线索 ID"
            onChange={(event) => setKeyword(event.target.value)}
            onSearch={(value) => setAppliedKeyword(value.trim())}
            style={{ width: 260 }}
          />
          <Typography.Text type="secondary">
            共 {leads.length} 条
          </Typography.Text>
        </Space>

        <Table<LeadSummary>
          rowKey="lead_id"
          loading={loading}
          columns={columns}
          dataSource={leads}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          expandable={{
            expandedRowRender: (record) => <StatusFlow status={record.status} />,
            rowExpandable: (record) => record.status !== undefined,
          }}
          locale={{ emptyText: '暂无线索，可在审核页录入并生成草稿' }}
        />
      </Card>
    </div>
  )
}
