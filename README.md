# B2B Sales Lead Conversion Agent

> 一个具备**确定性评分引擎**、**LLM 防幻觉邮件生成**、**状态机 + 人工审核门禁**的 B2B 销售线索转化自动化 Agent。

## 架构亮点

| 模块 | 职责 | 关键设计 |
|---|---|---|
| `src/scoring.py` | 线索评分 | **纯确定性加权**（预算/时间线/互动度/行业/决策级别），满分 100 分，禁止调用 LLM |
| `src/email_gen.py` | 邮件草稿 | LangChain + `JsonOutputParser` 强约束输出，`citations` 必须追溯 `Lead` 真实字段 |
| `src/review_gate.py` | 人工审核门禁 | **状态迁移唯一入口**，先 `validate_citations` 再 `transition`，返回审计日志 |
| `src/state_machine.py` | 状态机 | `new → qualified → proposal → negotiation → won/lost`，非法迁移抛 `InvalidTransitionError` |
| `src/api.py` | FastAPI 接口 | 独立 Pydantic 请求/响应模型，`CitationError → 422`、`InvalidTransitionError → 400` |
| `src/models.py` | 数据模型 | Pydantic v2 端到端类型安全 |
| `frontend/` | Web 界面 | React 18 + TypeScript + Ant Design 5，覆盖录入 → 评分 → 草稿 → 审核 → 状态流转全流程闭环 |

## 核心约束（防止工程事故）

- **评分禁止 LLM**：相同输入必得相同输出，评分引擎是纯函数
- **邮件禁止发送**：`email_gen` 只返回草稿，发送由 `review_gate.approve_draft()` 之后的外部流程触发
- **禁止绕过 review_gate**：`approve_draft` 是唯一调用 `state_machine.transition` 的合法入口
- **禁止绕过状态机**：状态只允许按固定顺序流转，禁止跳跃（如 `new → won`）
- **citation 强制校验**：草稿引用为空或与 `Lead` 真实值不符，一律返回 `422 Unprocessable Entity`

## 技术栈

| 层 | 技术 |
|---|---|
| 语言 | Python 3.11+ |
| 数据模型 | Pydantic v2 |
| LLM | LangChain + DashScope（OpenAI 兼容接口） |
| Web 框架 | FastAPI |
| 前端 | React 18 + TypeScript 5 + Ant Design 5 + Vite + axios + react-router-dom |
| 测试 | pytest |
| 部署 | Docker（多阶段构建 + 非 root 用户） |

## 文件结构

```text
B2B-Sales-Agent/
├── src/
│   ├── models.py        # Lead / EmailDraft Pydantic 模型
│   ├── scoring.py       # 确定性评分引擎（禁止 LLM）
│   ├── email_gen.py     # LLM 邮件生成 + validate_citations
│   ├── review_gate.py   # 人工审核门禁（状态迁移唯一入口）
│   ├── state_machine.py # 状态机 + InvalidTransitionError
│   ├── api.py           # FastAPI 路由层
│   └── main.py          # 本地演示入口
├── tests/               # pytest 单元测试，每个公共函数至少覆盖一条
│   ├── test_scoring.py
│   ├── test_email_gen.py
│   ├── test_state_machine.py
│   ├── test_review_gate.py
│   ├── test_api.py
│   └── test_skeleton.py
├── frontend/            # React 18 + TypeScript + Ant Design 5 前端
│   ├── package.json
│   ├── vite.config.ts   # /api 代理到 127.0.0.1:8000
│   └── src/
│       ├── api/         # axios client（拦截 400/422 detail）+ 类型契约 + 接口封装
│       ├── components/  # TierBadge / CitationList / StatusFlow / DraftEditor
│       ├── pages/       # LeadListPage / DraftReviewPage
│       ├── App.tsx      # 路由与布局
│       └── main.tsx
├── Dockerfile           # 多阶段构建，Runner 用 UID 1000 非 root
├── .dockerignore
├── .gitignore
├── requirements.txt
└── README.md
```

## 快速开始

### 环境变量

复制 `.env.example` 为 `.env`，填入你的 DashScope API Key：

```bash
cp .env.example .env
```

```dotenv
DASHSCOPE_API_KEY=your_key_here
DASHSCOPE_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
```



### 本地运行

```bash
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python -m pytest tests/ -q   # 跑测试
.venv\Scripts\python -m src.main            # 本地演示脚本
```
.venv\Scripts\uvicorn src.api:app --reload  # 启动 FastAPI（http://localhost:8000/docs）
```

### 前端运行

后端启动后，另开一个终端：

```bash
cd frontend
npm install
npm run dev    # http://localhost:5173，/api 由 Vite 代理到 127.0.0.1:8000
npm run build  # 类型检查 + 生产构建（tsc --noEmit && vite build）
```

> 前端默认通过 Vite 代理访问后端，无需处理跨域；如需直连，可设置环境变量 `VITE_API_BASE_URL`。

### Docker 部署

```bash
docker build -t sales-agent-api .
docker run -d -p 8000:8000 --name sales-agent-app --env-file .env sales-agent-api
```

> 当前 Dockerfile 仅构建后端 API；前端执行 `npm run build` 后，可用任意静态服务器托管 `frontend/dist/`。
## 界面预览

![Swagger UI](https://github.com/user-attachments/assets/4e72230c-499a-4742-895e-fd2bb2159755)
![Swagger UI](https://github.com/user-attachments/assets/4f367fbf-de52-4618-9635-c36d66788349)
![Swagger UI](https://github.com/user-attachments/assets/a441583d-99ac-44a6-a97a-9dbd3d4618c4)
## API 端点

| 方法 | 路径 | 说明 | 异常 |
|---|---|---|---|
| `POST` | `/leads/score` | 线索评分 | — |
| `POST` | `/leads/draft` | 生成邮件草稿 | citation 失败 → `422` |
| `POST` | `/leads/approve` | 人工审核 + 状态迁移 | citation 失败 → `422`；非法迁移 → `400` |
| `GET` | `/leads` | 线索列表，支持 `status` 精确过滤与 `keyword` 模糊搜索 | — |
| `GET` | `/leads/{lead_id}` | 单条线索详情（前端跟进回显） | 未找到 → `404` |
| `GET` | `/leads/{lead_id}/status` | 查询线索状态 | 未找到 → `404` |

## 状态流转

```text
new ─────> qualified ──────> proposal ──────> negotiation ────> won
                                                 └───────────────> lost
```

非法跳跃（如 `new → negotiation`、`qualified → won`）会被 `state_machine` 拦截，
抛出 `InvalidTransitionError`，接口层统一返回 `400 Bad Request`。
