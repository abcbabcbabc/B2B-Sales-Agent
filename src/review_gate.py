"""人工审核门禁。approve_draft 是触发状态迁移的唯一合法入口。"""

from datetime import datetime, timezone

from src.email_gen import validate_citations
from src.models import EmailDraft, Lead
from src.state_machine import transition


def approve_draft(
    lead: Lead,
    draft: EmailDraft,
    new_state: str,
    reviewer: str,
    modified_body: str | None = None,
) -> dict[str, object]:
    """审核通过后迁移状态并返回审计日志。

    流程：引用校验（失败抛 CitationError，不迁移）-> 状态迁移 -> 返回审计日志。
    """
    # 先做防幻觉校验；只有校验通过才允许进入状态迁移
    validate_citations(draft, lead)

    previous_status: str = lead.status
    final_draft: str = modified_body if modified_body is not None else draft.email_body

    transition(lead, new_state)

    # 审计日志：reviewer / timestamp / lead_id / original_draft / final_draft /
    # previous_status / new_status / citation_check_result
    return {
        "reviewer": reviewer,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "lead_id": lead.lead_id,
        "original_draft": draft.email_body,
        "final_draft": final_draft,
        "previous_status": previous_status,
        "new_status": lead.status,
        "citation_check_result": "valid",
    }
