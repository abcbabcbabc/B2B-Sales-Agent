"""邮件草稿生成。仅返回草稿，禁止实现任何邮件发送逻辑。

防幻觉约束：LLM 必须返回结构化 JSON（email_body + citations），
citations 中的每条引用都必须能追溯到 Lead 的真实字段。
"""

import os

from dotenv import load_dotenv
from langchain_core.output_parsers import JsonOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_openai import ChatOpenAI

from src.models import EmailDraft, Lead

load_dotenv()

# 默认走 DashScope 的 OpenAI 兼容接口，可用环境变量覆盖
_DEFAULT_MODEL = "qwen-plus"
_DEFAULT_BASE_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1"


class CitationError(Exception):
    """引用校验失败：引用为空或无法对应到线索的真实字段。"""


_SYSTEM_PROMPT = """你是一位资深 B2B 销售，负责根据线索信息和评分等级撰写首次触达邮件。

硬性规则：
1. 只能使用「线索信息」中出现的事实，禁止编造预算、时间、公司规模、痛点等任何信息。
2. 必须返回 JSON 对象，且只包含两个字段：
   - email_body: 字符串，邮件正文（含称呼与落款，不要包含标题以外的额外说明）。
   - citations: 字符串数组，每条格式为 "<字段名>: <字段值>"，例如 "budget: 60000"、
     "industry_match: True"。每条引用必须逐字对应线索信息中的真实字段与取值，
     且 citations 至少包含一条。
3. 不要输出 JSON 以外的任何文字。"""

_HUMAN_PROMPT = """线索信息：
- company: {company}
- contact: {contact}
- budget: {budget}
- timeline: {timeline}
- engagement_count: {engagement_count}
- industry_match: {industry_match}
- decision_level: {decision_level}

评分等级：{tier}

请据此撰写邮件，并按要求返回 JSON。"""


def _build_llm() -> ChatOpenAI:
    """基于 .env 中的 DashScope 配置初始化 LLM（不涉及任何发送能力）。"""
    api_key: str | None = os.getenv("DASHSCOPE_API_KEY")
    if not api_key:
        raise RuntimeError("未配置 DASHSCOPE_API_KEY，无法初始化 LLM")

    return ChatOpenAI(
        model=os.getenv("DASHSCOPE_MODEL", _DEFAULT_MODEL),
        base_url=os.getenv("DASHSCOPE_BASE_URL", _DEFAULT_BASE_URL),
        api_key=api_key,
        temperature=0,
    )


def generate_email(lead: Lead, tier: str) -> EmailDraft:
    """调用 LLM 生成邮件草稿，返回 EmailDraft（仅草稿，不发送）。"""
    prompt = ChatPromptTemplate.from_messages(
        [("system", _SYSTEM_PROMPT), ("human", _HUMAN_PROMPT)]
    )
    parser = JsonOutputParser(pydantic_object=EmailDraft)
    chain = prompt | _build_llm() | parser

    raw: dict = chain.invoke(
        {
            "company": lead.company,
            "contact": lead.contact,
            "budget": lead.budget,
            "timeline": lead.timeline,
            "engagement_count": lead.engagement_count,
            "industry_match": lead.industry_match,
            "decision_level": lead.decision_level,
            "tier": tier,
        }
    )
    return EmailDraft.model_validate(raw)


def _value_matches(field_value: object, raw_value: str) -> bool:
    """判断引用中的取值是否与 Lead 字段的真实值一致。"""
    text = raw_value.strip()

    if isinstance(field_value, bool):
        return text.lower() == str(field_value).lower()

    if isinstance(field_value, (int, float)):
        try:
            return float(text.replace(",", "")) == float(field_value)
        except ValueError:
            return False

    return text.casefold() == str(field_value).strip().casefold()


def validate_citations(draft: EmailDraft, lead: Lead) -> None:
    """校验草稿的每条引用都能对应到 Lead 的真实字段，否则抛出 CitationError。"""
    if not draft.citations:
        raise CitationError("没有引用依据")

    valid_fields: set[str] = set(Lead.model_fields)

    for citation in draft.citations:
        field_name, sep, raw_value = citation.partition(":")
        field_name = field_name.strip()

        if not sep or not field_name or not raw_value.strip():
            raise CitationError(f"引用格式无效：{citation!r}")

        if field_name not in valid_fields:
            raise CitationError(f"引用了不存在的字段：{citation!r}")

        if not _value_matches(getattr(lead, field_name), raw_value):
            raise CitationError(
                f"引用与线索不一致：{citation!r}，实际 {field_name}={getattr(lead, field_name)!r}"
            )
