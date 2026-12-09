"""FastAPI 接口层：暴露评分、草稿生成、人工审核门禁与状态查询能力。"""

from typing import NoReturn

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from src.email_gen import CitationError, generate_email, validate_citations
from src.models import EmailDraft, Lead
from src.review_gate import approve_draft
from src.scoring import score_lead
from src.state_machine import InvalidTransitionError

# 内存线索库：草稿生成时登记，供审核与状态查询使用
_LEADS: dict[str, Lead] = {}


# ---------------- 请求/响应模型（不直接暴露内部 Lead / EmailDraft） ----------------


class LeadRequestBase(BaseModel):
    """线索请求字段。"""

    lead_id: str | None = Field(default=None, description="线索 ID，可选；不传则新建")
    company: str = Field(description="公司名称")
    contact: str = Field(description="联系人")
    budget: float = Field(description="预算金额")
    timeline: str = Field(description="采购时间线")
    engagement_count: int = Field(description="互动次数")
    industry_match: bool = Field(description="行业是否匹配")
    decision_level: str = Field(description="决策层级")


class ScoreRequest(LeadRequestBase):
    """评分请求。"""


class ScoreResponse(BaseModel):
    """评分响应。"""

    score: int = Field(description="总分")
    tier: str = Field(description="分级：hot / warm / cold")


class DraftRequest(LeadRequestBase):
    """草稿生成请求。"""


class DraftResponse(BaseModel):
    """草稿生成响应。"""

    lead_id: str = Field(description="线索 ID，用于后续审核与状态查询")
    email_body: str = Field(description="邮件正文草稿")
    citations: list[str] = Field(description="引用依据")


class DraftPayload(BaseModel):
    """审核时提交的草稿内容。"""

    email_body: str = Field(description="邮件正文")
    citations: list[str] = Field(description="引用依据")


class ApproveRequest(BaseModel):
    """人工审核请求。"""

    lead_id: str = Field(description="线索 ID")
    draft: DraftPayload = Field(description="待审核草稿")
    new_state: str = Field(description="目标状态")
    reviewer: str = Field(description="审核人")


class AuditLogResponse(BaseModel):
    """审计日志响应。"""

    reviewer: str
    timestamp: str
    lead_id: str
    original_draft: str
    final_draft: str
    previous_status: str
    new_status: str
    citation_check_result: str


class StatusResponse(BaseModel):
    """线索状态响应。"""

    lead_id: str
    status: str


class LeadSummary(BaseModel):
    """线索列表项：基础信息 + 实时评分。"""

    lead_id: str
    company: str
    contact: str
    status: str
    score: int
    tier: str


class LeadDetail(BaseModel):
    """线索详情：完整业务字段 + 当前状态，用于跟进页面回显。"""

    lead_id: str
    company: str
    contact: str
    budget: float
    timeline: str
    engagement_count: int
    industry_match: bool
    decision_level: str
    status: str


# ---------------- 内部工具 ----------------


def _to_lead(payload: LeadRequestBase) -> Lead:
    """把请求模型转换为内部 Lead，不登记到线索库。"""
    fields = payload.model_dump(exclude={"lead_id"})
    if payload.lead_id:
        return Lead(lead_id=payload.lead_id, **fields)
    return Lead(**fields)


def _resolve_lead(payload: LeadRequestBase) -> Lead:
    """按 lead_id 复用已登记的线索，否则新建并登记。"""
    if payload.lead_id and payload.lead_id in _LEADS:
        return _LEADS[payload.lead_id]

    lead = _to_lead(payload)
    _LEADS[lead.lead_id] = lead
    return lead


def _get_lead(lead_id: str) -> Lead:
    """按 ID 取线索，不存在时返回 404。"""
    lead = _LEADS.get(lead_id)
    if lead is None:
        raise HTTPException(status_code=404, detail=f"线索不存在：{lead_id}")
    return lead


def _raise_citation_error(exc: CitationError) -> NoReturn:
    """把引用校验失败统一转换为 422。"""
    raise HTTPException(
        status_code=422,
        detail=f"草稿引用校验失败，已阻断：{exc}",
    )


# ---------------- 路由 ----------------


app = FastAPI(title="Sales Agent API")

# 允许任意前端来源跨域访问
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.post("/leads/score", response_model=ScoreResponse)
def score(request: ScoreRequest) -> ScoreResponse:
    """对线索评分，返回总分与分级（无副作用）。"""
    score_value, tier = score_lead(_to_lead(request))
    return ScoreResponse(score=score_value, tier=tier)


@app.post("/leads/draft", response_model=DraftResponse)
def draft(request: DraftRequest) -> DraftResponse:
    """生成邮件草稿；引用校验失败返回 422，不返回 500。"""
    lead = _resolve_lead(request)
    email_draft: EmailDraft = generate_email(lead, score_lead(lead)[1])

    try:
        validate_citations(email_draft, lead)
    except CitationError as exc:
        _raise_citation_error(exc)

    return DraftResponse(
        lead_id=lead.lead_id,
        email_body=email_draft.email_body,
        citations=email_draft.citations,
    )


@app.post("/leads/approve", response_model=AuditLogResponse)
def approve(request: ApproveRequest) -> AuditLogResponse:
    """人工审核门禁：引用校验后迁移状态，返回审计日志。"""
    lead = _get_lead(request.lead_id)
    email_draft = EmailDraft(
        email_body=request.draft.email_body,
        citations=request.draft.citations,
    )

    try:
        audit_log = approve_draft(
            lead=lead,
            draft=email_draft,
            new_state=request.new_state,
            reviewer=request.reviewer,
        )
    except CitationError as exc:
        _raise_citation_error(exc)
    except InvalidTransitionError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return AuditLogResponse(**audit_log)


@app.get("/leads/{lead_id}", response_model=LeadDetail)
def get_lead_detail(lead_id: str) -> LeadDetail:
    """获取单条线索详情，用于跟进页面回显。"""
    lead = _get_lead(lead_id)
    return LeadDetail(**lead.model_dump())


@app.get("/leads/{lead_id}/status", response_model=StatusResponse)
def get_status(lead_id: str) -> StatusResponse:
    """查询线索当前状态。"""
    lead = _get_lead(lead_id)
    return StatusResponse(lead_id=lead.lead_id, status=lead.status)


@app.get("/leads", response_model=list[LeadSummary])
def list_leads(
    status: str | None = None,
    keyword: str | None = None,
) -> list[LeadSummary]:
    """列出全部已登记线索，支持按状态精确过滤和关键字模糊搜索。"""
    keyword_lower: str = (keyword or "").strip().lower()

    summaries: list[LeadSummary] = []
    for lead in _LEADS.values():
        if status and lead.status != status:
            continue
        # 关键字匹配公司、联系人、线索 ID，忽略大小写
        if keyword_lower and not any(
            keyword_lower in value.lower()
            for value in (lead.company, lead.contact, lead.lead_id)
        ):
            continue

        score_value, tier = score_lead(lead)
        summaries.append(
            LeadSummary(
                lead_id=lead.lead_id,
                company=lead.company,
                contact=lead.contact,
                status=lead.status,
                score=score_value,
                tier=tier,
            )
        )
    return summaries
