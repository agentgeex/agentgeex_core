/**
 * Quick command parameter control (ParamField, reused by the send dialog)
 */
export default {
  selectAgent: "请选择 Agent…",
  selectHost: "请选择主机…",
  selectProject: "请选择项目…",
  selectTask: "请选择任务…",
  select: "请选择…",
  noOptions: "（系统内暂无可选项）",
  yes: "是 (true)",
  no: "否 (false)",
  inputNumber: "请输入数字",
  input: "请输入…",
  sourceHint: "候选来源：{{source}}",
  /* [2026-12-08] Agent picker window (see components/agentgeex/agent-picker-dialog.tsx) */
  picker: {
    title: "选择 Agent",
    desc: "共 {{count}} 个 Agent · 按「主机 → 项目」分组，可直接搜索",
    selectedNow: "当前：{{name}}",
    search: "搜索名称 / ID / 项目 / 主机…",
    noMatch: "没有匹配「{{q}}」的 Agent",
    noAgents: "（暂无可选 Agent）",
    host: "主机",
    project: "项目",
    unassignedHost: "（未绑定主机）",
    unassignedProject: "（未绑定项目）",
    count: "匹配 {{count}} 个",
    clear: "清除选择",
    close: "关闭",
  },
} as const;
