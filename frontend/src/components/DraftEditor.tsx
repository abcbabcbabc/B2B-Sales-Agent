import { Input } from 'antd'

interface DraftEditorProps {
  /** 邮件正文 */
  value: string
  /** 正文变化回调，审核人可在此修改草稿 */
  onChange: (value: string) => void
  rows?: number
  disabled?: boolean
}

/** 邮件草稿编辑区 */
export default function DraftEditor({
  value,
  onChange,
  rows = 10,
  disabled = false,
}: DraftEditorProps) {
  return (
    <Input.TextArea
      value={value}
      onChange={(event) => onChange(event.target.value)}
      rows={rows}
      disabled={disabled}
      showCount
      placeholder="邮件正文草稿"
    />
  )
}
