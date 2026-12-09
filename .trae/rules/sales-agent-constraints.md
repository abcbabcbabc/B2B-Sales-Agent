## 禁止任何代码直接调用邮件发送接口（SMTP、SendGrid 等）。邮件生成模块只能返回草稿字符串，发送动作只能由 review_gate.approve_draft() 之后的外部流程触发。
## 禁止 Agent 的任何输出直接写入或修改 CRM 原始数据。所有线索状态变更必须通过 state_machine.transition(lead_id, new_state) 函数执行。
## 禁止 在评分逻辑中使用 LLM。评分引擎必须是纯确定性代码，输入相同则输出必须相同。
## 所有工具调用（评分、邮件生成、状态查询）的输入和输出必须使用 src/models.py 中定义的 Pydantic 模型，禁止使用裸 dict 或自由文本传递业务数据。
## 邮件生成函数的返回值必须包含 email_body 和 citations 两个字段。citations 中的每一条引用必须能追溯到输入 Lead 对象中的某个具体字段（如 budget、engagement_count），禁止生成输入中不存在的引用依据。
## 当 citations 为空或包含无效字段时，validate_citations() 必须抛出 CitationError，邮件草稿状态置为 invalid，不得进入人工审核队列。
## 线索状态仅允许按以下顺序流转：new → qualified → proposal → negotiation → won / lost。禁止任何跳跃式迁移（如 new 直接到 negotiation）。
## 状态迁移函数必须校验当前状态和目标状态的合法性，非法迁移必须抛出 InvalidTransitionError。
## 邮件草稿和分级结论在进入 pending 队列后，必须经过 review_gate.approve_draft() 才能触发状态迁移。禁止绕过 review_gate 直接调用 state_machine.transition()。
## 每次状态迁移必须记录：reviewer、timestamp、original_draft、final_draft、citation_check_result。
## 使用 Python 3.11+，所有函数必须带类型注解。
## 数据模型统一使用 Pydantic v2，禁止使用 dataclass 或裸类定义业务实体。
## 测试框架使用 pytest，每个公共函数必须至少有一个对应的测试用例，异常路径的测试必须覆盖。
## 文件组织：模型在 src/models.py，评分在 src/scoring.py，邮件生成在 src/email_gen.py，门禁在 src/review_gate.py，状态机在 src/state_machine.py。禁止在 main.py 中编写业务逻辑。