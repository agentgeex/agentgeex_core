/**
 * Quick command parameter controls (ParamField, reused by the send dialog)
 */
export default {
  selectAgent: "Pick an agent…",
  selectHost: "Pick a host…",
  selectProject: "Pick a project…",
  selectTask: "Pick a task…",
  select: "Pick one…",
  noOptions: "(No options available in the system)",
  yes: "Yes (true)",
  no: "No (false)",
  inputNumber: "Enter a number",
  input: "Enter a value…",
  sourceHint: "Options from: {{source}}",
  /* [2026-12-08] Agent picker window (see components/agentgeex/agent-picker-dialog.tsx) */
  picker: {
    title: "Pick an agent",
    desc: "{{count}} agents · grouped by host → project, searchable",
    selectedNow: "Current: {{name}}",
    search: "Search name / ID / project / host…",
    noMatch: "No agent matches “{{q}}”",
    noAgents: "(No agents available)",
    host: "Host",
    project: "Project",
    unassignedHost: "(no host)",
    unassignedProject: "(no project)",
    count: "{{count}} matched",
    clear: "Clear selection",
    close: "Close",
  },
} as const;
