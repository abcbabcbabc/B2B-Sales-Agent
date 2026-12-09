\# 🤖 B2B 销售线索转化 Agent (B2B Sales Agent)



这是一个基于大语言模型（LLM）的企业级 B2B 销售外联辅助系统。本项目致力于解决大模型在业务落地中“容易产生幻觉”以及“越权执行副作用操作”的核心痛点。



\## 🌟 核心亮点

1\. \*\*防幻觉校验机制 (Anti-Hallucination)\*\*：强制 LLM 输出带引用依据（Citations）的结构化 JSON，在代码层实现严格校验。若找不到真实依据，API 将拦截并返回 422 状态码，确保外发邮件 100% 有据可查。

2\. \*\*人工门禁与状态机 (Human-in-the-Loop)\*\*：Agent 仅提供邮件草稿，必须通过 `review\_gate` 人工审核后，才能触发线索状态机的流转。所有操作留存结构化审计日志，防止 Agent 越权。

3\. \*\*确定性评分引擎\*\*：基于纯规则引擎实现 5 维度线索打分（Hot/Warm/Cold），完全剥离大模型依赖，确保业务判断的可复现性与可解释性。

4\. \*\*工程化交付\*\*：使用 FastAPI 提供 RESTful 接口，并包含多阶段构建、非 root 用户运行的 Dockerfile。



\## 🛠️ 技术栈

\- 语言：Python 3.11+

\- 框架：FastAPI, LangChain, Pydantic

\- 测试：Pytest

\- 部署：Docker, Uvicorn



\## 🚀 快速开始



\### 1. 本地运行

```bash

\# 安装依赖

pip install -r requirements.txt



\# 配置环境变量（请在根目录创建 .env 文件并填入你的 API KEY）

\# OPENAI\_API\_KEY=sk-xxxxxx



\# 启动服务

uvicorn src.api:app --reload

