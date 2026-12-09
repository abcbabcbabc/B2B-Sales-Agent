"""入口脚本：串联评分、邮件生成、引用校验、人工审核门禁与非法迁移测试。"""

import time

from src.email_gen import CitationError, generate_email, validate_citations
from src.models import EmailDraft, Lead
from src.scoring import score_lead
from src.review_gate import approve_draft
from src.state_machine import InvalidTransitionError


def main() -> None:
    lead = Lead(
        company="示例科技有限公司",
        contact="张三",
        budget=60000.0,
        timeline="Immediate",
        engagement_count=5,
        industry_match=True,
        decision_level="C-level",
    )

    score, tier = score_lead(lead)
    print(f"score={score}, tier={tier}")

    # 1. Agent 生成草稿
    draft = generate_email(lead, tier)
    validate_citations(draft, lead)
    print(f"\n[Agent] 生成草稿完毕，准备提交人工审核。当前状态: {lead.status}")

    # 2. 模拟人工审核门禁
    print("\n--- 👨‍💼 触发人工审核门禁 ---")
    # 销售经理觉得原稿太生硬，稍微修改了结尾
    modified_email = draft.email_body + "\n\n期待您的回复！"

    # 3. 审核通过，触发状态迁移
    try:
        audit_log = approve_draft(
            lead=lead,
            draft=draft,
            new_state="qualified",  # 提议晋升为合格线索
            reviewer="Manager_Wang",
            modified_body=modified_email,
        )

        print("✅ 审核通过，状态已流转！")
        print(f"当前线索状态: {lead.status}")
        print("📝 审计日志已生成:")
        for key, value in audit_log.items():
            print(f"  - {key}: {value}")

    except InvalidTransitionError as e:
        print(f"❌ 流转失败：{e}")
    except Exception as e:
        print(f"❌ 审核失败：{e}")

    # 4. 测试非法跳跃（比如直接从 qualified 跳跃到 won）
    print("\n--- 🚨 测试非法状态跳跃 ---")
    try:
        # 我们尝试不通过 review_gate，直接硬闯状态机
        from src.state_machine import transition

        transition(lead, "won")
    except InvalidTransitionError as e:
        print(f"✅ 拦截成功！状态机阻止了非法越权操作：{e}")


if __name__ == "__main__":
    main()
