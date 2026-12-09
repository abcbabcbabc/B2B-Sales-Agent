import { Alert, List, Space, Tag, Typography } from 'antd'

interface CitationListProps {
  /** 引用依据，每一条均应可追溯到 Lead 对象中的具体字段 */
  citations: string[]
}

/** 把 "field: value" 格式的引用拆成字段名与取值，格式不符时返回 null */
function splitCitation(citation: string): { field: string; value: string } | null {
  const separatorIndex = citation.indexOf(':')
  if (separatorIndex <= 0) {
    return null
  }
  return {
    field: citation.slice(0, separatorIndex).trim(),
    value: citation.slice(separatorIndex + 1).trim(),
  }
}

/** 大模型引用依据列表：每条引用对应线索中的一个真实字段 */
export default function CitationList({ citations }: CitationListProps) {
  if (citations.length === 0) {
    return (
      <Alert
        type="warning"
        showIcon
        message="无引用依据"
        description="引用校验将阻断该草稿，无法进入人工审核队列。"
      />
    )
  }

  return (
    <List
      size="small"
      bordered
      header={
        <Space size="small">
          <Typography.Text strong>引用依据</Typography.Text>
          <Tag color="blue">{citations.length} 条</Tag>
        </Space>
      }
      dataSource={citations}
      renderItem={(item, index) => {
        const parts = splitCitation(item)
        return (
          <List.Item>
            <Space size="small" wrap>
              <Typography.Text type="secondary">{index + 1}.</Typography.Text>
              {parts ? (
                <>
                  <Tag color="geekblue">{parts.field}</Tag>
                  <Typography.Text>{parts.value}</Typography.Text>
                </>
              ) : (
                <Typography.Text>{item}</Typography.Text>
              )}
            </Space>
          </List.Item>
        )
      }}
    />
  )
}
