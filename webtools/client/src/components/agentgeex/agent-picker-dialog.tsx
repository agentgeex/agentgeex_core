/**
 * components/agentgeex/agent-picker-dialog.tsx — Agent picker (popup window + search + host/project grouping)
 *
 * [2026-12-08 Feng] Reported: in the quick-command parameter form, an agent parameter (e.g. `agent_clone` picking a
 *  template) opens a dropdown that is simply too long — "I had trouble finding it, there are too many".
 *  Feng offered two ideas and recommended the second: "make a popup window and choose inside it — solve it once and
 *  for all".
 *
 * ★ Why the popup, not "add a project group to the dropdown" (idea one)
 *  A Radix Select panel is roughly one screen of rows (~300px). Adding a project level to it only turns
 *  "the list is long" into "there are many groups and you still scroll". A window gives dozens of rows at once plus
 *  search-as-you-type, which does not degrade as the fleet grows. Idea one is not lost: the window itself is grouped
 *  **host → project → agent**, and that order is exactly the sort order Feng asked for.
 *
 * ★ Why grouping is three levels and not two
 *  A host can carry several projects and one project can span hosts, so neither alone is a unique key.
 *  Sorting host-first keeps "same machine" neighbours (what the old dropdown did); the project level inside it
 *  answers Feng's "then by project".
 *
 * ★ Why search matches project/host too, not only the agent name
 *  People remember "the one in the book project on this mac" more often than the exact agent id.
 *  Matching the breadcrumb as well means one query reaches the row you are thinking of.
 */
import * as React from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { OnlineDot } from "@/components/ui/online-dot";
import { cn } from "@/lib/utils";
import {
  agentStateLabel, listHosts, listProjects, sortByQuickProject,
} from "@/providers/agentgeex";
import type { AgentRow } from "@/mock/agentgeex";

/* Same in-group order as the agents page (PM first → role weight → online first → name).
   Deliberately duplicated rather than imported from pages/agentgeex/agents.tsx: a page must not become
   a dependency of a shared control, or the next page edit silently changes every picker. */
const ROLE_WEIGHT: Record<string, number> = {
  project_manager: 0,
  workshop_manager: 1,
  host_manager: 2,
  agent_manager: 3,
  worker: 4,
};

function compareAgents(a: AgentRow, b: AgentRow): number {
  const ra = ROLE_WEIGHT[a.role] ?? 4;
  const rb = ROLE_WEIGHT[b.role] ?? 4;
  if (ra !== rb) return ra - rb;
  const oa = a.status === "online" ? 0 : 1;
  const ob = b.status === "online" ? 0 : 1;
  if (oa !== ob) return oa - ob;
  return (a.name || a.id).localeCompare(b.name || b.id) || a.id.localeCompare(b.id);
}

interface PickerProject {
  projectId: string;
  projectName: string;
  agents: AgentRow[];
}

interface PickerHost {
  hostId: string;
  hostLabel: string;
  projects: PickerProject[];
  total: number;
}

function buildGroups(agents: AgentRow[], unassignedHost: string, unassignedProject: string): PickerHost[] {
  const hostAlias = new Map(listHosts().map((h) => [h.id, h.alias || h.id]));
  const projectName = new Map(listProjects().map((p) => [p.id, p.name || p.id]));

  const byHost = new Map<string, Map<string, AgentRow[]>>();
  for (const a of agents) {
    const h = a.host_id || "";
    const p = a.project_id || "";
    if (!byHost.has(h)) byHost.set(h, new Map());
    const pmap = byHost.get(h)!;
    if (!pmap.has(p)) pmap.set(p, []);
    pmap.get(p)!.push(a);
  }

  const groups: PickerHost[] = [];
  for (const [hostId, pmap] of byHost) {
    /* Name first, then pinned-to-top: sortByQuickProject is a stable sort that only lifts the pinned ones,
       so unpinned projects keep alphabetical order. */
    const rows = [...pmap.entries()]
      .map(([projectId, list]) => ({
        projectId,
        projectName: projectName.get(projectId) || projectId || unassignedProject,
        agents: [...list].sort(compareAgents),
      }))
      .sort((x, y) => x.projectName.localeCompare(y.projectName));
    const projects = sortByQuickProject(rows, (r) => r.projectId);
    groups.push({
      hostId,
      hostLabel: hostId ? (hostAlias.get(hostId) || hostId) : unassignedHost,
      projects,
      total: projects.reduce((n, p) => n + p.agents.length, 0),
    });
  }
  /* "No host" goes last — same rule as the old dropdown: incomplete data must not sit in front of the user. */
  groups.sort((x, y) => (x.hostId || "\uffff").localeCompare(y.hostId || "\uffff"));
  return groups;
}

export interface AgentPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Candidates (already narrowed by the caller, e.g. host cascade). */
  agents: AgentRow[];
  /** Currently selected agent id ("" = none). */
  value: string;
  onSelect: (agentId: string) => void;
  /** Optional title override (defaults to the shared "Pick an agent"). */
  title?: string;
}

export function AgentPickerDialog({
  open, onOpenChange, agents, value, onSelect, title,
}: AgentPickerDialogProps) {
  const { t } = useTranslation();
  const [query, setQuery] = React.useState("");

  /* Reopen with a clean query: a leftover filter is the classic "I opened it and my agent is not there" bug. */
  React.useEffect(() => { if (open) setQuery(""); }, [open]);

  const groups = React.useMemo(() => {
    /* Multi-keyword AND search: "图书 项目" must narrow to the project rows, not be treated as one literal
       substring (nobody types the space on purpose; they type two things they remember). */
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const projectName = new Map(listProjects().map((p) => [p.id, p.name || ""]));
    const hostAlias = new Map(listHosts().map((h) => [h.id, h.alias || ""]));
    const filtered = tokens.length === 0
      ? agents
      : agents.filter((a) => {
        /* Project/host names are part of the haystack: people remember "the one in the book project on this mac"
           far more often than an exact agent id. */
        const hay = [a.name, a.id, a.project_id, a.host_id,
          projectName.get(a.project_id), hostAlias.get(a.host_id)]
          .map((x) => (x || "").toLowerCase()).join(" ");
        return tokens.every((tk) => hay.includes(tk));
      });
    return buildGroups(
      filtered,
      t("quickCmdDialog.picker.unassignedHost"),
      t("quickCmdDialog.picker.unassignedProject"),
    );
  }, [agents, query, t]);

  const matched = groups.reduce((n, g) => n + g.total, 0);
  const selected = agents.find((a) => a.id === value);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* `p-0 gap-0` + explicit flex column: the header/footer stay put and only the list scrolls,
          so the search box never scrolls out of reach in a long list. */}
      <DialogContent
        className="flex h-[82vh] max-h-[82vh] w-full max-w-4xl flex-col gap-0 p-0"
        data-testid="agent-picker"
      >
        <DialogHeader className="shrink-0 border-b px-5 py-3 pr-12">
          <DialogTitle className="text-base">{title || t("quickCmdDialog.picker.title")}</DialogTitle>
          <DialogDescription className="text-xs">
            {selected
              ? t("quickCmdDialog.picker.selectedNow", { name: `${selected.name || selected.id} (${selected.id})` })
              : t("quickCmdDialog.picker.desc", { count: agents.length })}
          </DialogDescription>
        </DialogHeader>

        <div className="shrink-0 px-5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("quickCmdDialog.picker.search")}
              className="h-9 pl-8"
              data-testid="agent-picker-search"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3" data-testid="agent-picker-list">
          {agents.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-muted-foreground">
              {t("quickCmdDialog.picker.noAgents")}
            </div>
          ) : matched === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-muted-foreground" data-testid="agent-picker-empty">
              {t("quickCmdDialog.picker.noMatch", { q: query.trim() })}
            </div>
          ) : (
            groups.map((g) => (
              <div key={g.hostId || "__none__"}>
                {/* Sticky host row: 32px tall; the project row below sticks right under it (top-8). */}
                <div className="sticky top-0 z-10 flex h-8 items-center gap-2 bg-card/95 px-2 backdrop-blur">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("quickCmdDialog.picker.host")}
                  </span>
                  <span className="truncate text-xs font-medium">{g.hostLabel}</span>
                  <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{g.total}</span>
                </div>
                {g.projects.map((p) => (
                  <div key={p.projectId || "__none__"}>
                    <div className="sticky top-8 z-[9] flex h-7 items-center gap-2 bg-card/95 pl-4 pr-2 backdrop-blur">
                      <span className="truncate text-[11px] text-muted-foreground">
                        {t("quickCmdDialog.picker.project")} · {p.projectName}
                      </span>
                      <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{p.agents.length}</span>
                    </div>
                    {p.agents.map((a) => {
                      const isSel = a.id === value;
                      const state = agentStateLabel(a);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          data-testid={`agent-picker-row-${a.id}`}
                          onClick={() => { onSelect(a.id); onOpenChange(false); }}
                          className={cn(
                            "flex w-full items-center gap-2 rounded-md py-1.5 pl-6 pr-2 text-left text-sm transition-colors hover:bg-accent",
                            isSel && "bg-accent/70",
                          )}
                        >
                          <OnlineDot
                            show={a.status === "online"}
                            title={a.status === "online" ? t("agentsPage.status.online") : undefined}
                          />
                          <span className="min-w-0 flex-1 truncate">{a.name || a.id}</span>
                          {/* Clone instances carry name == id; printing both just doubles the noise. */}
                          {a.name && a.name !== a.id ? (
                            <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{a.id}</span>
                          ) : null}
                          {state && (
                            <span className="shrink-0 rounded border border-border px-1 py-px text-[10px] leading-4 text-muted-foreground">
                              {state}
                            </span>
                          )}
                          <Check className={cn("h-4 w-4 shrink-0", isSel ? "opacity-100" : "opacity-0")} />
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            ))
          )}
        </div>

        <DialogFooter className="shrink-0 flex-row items-center justify-between border-t px-5 py-3 sm:justify-between">
          <span className="text-xs text-muted-foreground" data-testid="agent-picker-count">
            {t("quickCmdDialog.picker.count", { count: matched })}
          </span>
          <span className="flex items-center gap-2">
            {value ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => { onSelect(""); onOpenChange(false); }}
                data-testid="agent-picker-clear"
              >
                {t("quickCmdDialog.picker.clear")}
              </Button>
            ) : null}
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              {t("quickCmdDialog.picker.close")}
            </Button>
          </span>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * AgentPickerField — the form control used by ParamField for `source: "agent"`.
 *
 * Trigger keeps the historical `qc-param-<name>` testid: it is still "the control for this parameter",
 * only its shape changed from a Select to a button that opens the window.
 */
export function AgentPickerField({
  name, agents, value, onChange, disabled,
}: {
  name: string;
  agents: AgentRow[];
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = React.useState(false);
  const selected = agents.find((a) => a.id === value);

  return (
    <>
      <button
        type="button"
        data-testid={`qc-param-${name}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={cn(
          "flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors",
          "hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
          disabled && "cursor-not-allowed opacity-50 hover:bg-transparent",
        )}
      >
        {selected ? (
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <OnlineDot show={selected.status === "online"} />
            <span className="min-w-0 truncate">{selected.name || selected.id}</span>
            {selected.name && selected.name !== selected.id ? (
              <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{selected.id}</span>
            ) : null}
          </span>
        ) : value ? (
          /* Value no longer in the candidate list (e.g. the host cascade narrowed it out) — show the raw id
             instead of pretending nothing is selected. */
          <span className="min-w-0 truncate font-mono text-xs">{value}</span>
        ) : (
          <span className="text-muted-foreground">{t("quickCmdDialog.selectAgent")}</span>
        )}
        <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
      </button>

      <AgentPickerDialog
        open={open}
        onOpenChange={setOpen}
        agents={agents}
        value={value}
        onSelect={onChange}
      />
    </>
  );
}
