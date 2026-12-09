"""业务数据模型（Pydantic v2）。"""

import uuid

from pydantic import BaseModel, Field


class Lead(BaseModel):
    """销售线索。"""

    lead_id: str = Field(
        default_factory=lambda: uuid.uuid4().hex, description="线索唯一标识"
    )
    company: str = Field(description="公司名称")
    contact: str = Field(description="联系人")
    budget: float = Field(description="预算金额")
    timeline: str = Field(description="采购时间线")
    engagement_count: int = Field(description="互动次数")
    industry_match: bool = Field(description="行业是否匹配")
    decision_level: str = Field(description="决策层级")
    status: str = Field(default="new", description="线索状态")


class EmailDraft(BaseModel):
    """邮件草稿。发送动作不在此模块内触发。"""

    email_body: str = Field(description="邮件正文草稿")
    citations: list[str] = Field(default_factory=list, description="引用依据")
