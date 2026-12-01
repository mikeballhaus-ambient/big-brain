# Manual walkthrough scenarios (Chat + ECAN)

Copy-paste **prompts** and check **Expected** results. For env defaults and lab knobs, see [`local-ecan-testing.md`](local-ecan-testing.md). For infra smoke, see [`../plans/verification-runbook.md`](../plans/verification-runbook.md).

---

## Before you start (once per session)

| Step | Action |
|------|--------|
| 1 | **Runtime** → manifest verified; **LLM** (and embed) **running** (`GET /api/v1/runtime/status` → `overall: running` if you prefer curl). |
| 2 | Open **Chat** on a **fresh tab** (+). Confirm **Tools for this chat** shows **all servers** (or enable **Session todos**, **Session delegation**, **Time** at minimum). **Use MCP tools** on. |
| 3 | Confirm **Knowledge for this chat** includes at least one **ready** dataset (e.g. after `npm run seed:samples`). |
| 4 | (ECAN paths) **ECAN lab → Configuration**: ECAN reference **on**, assurance as you intend (`standard` is friendlier for first walks; `high-assurance` needs **Catalog** competences linked). |
| 5 | (Delegation) **ECAN lab → Configuration → Sub-agent policy**: parent may delegate; **allowed child templates** include a delegate-child template (seed usually has this). |

---

## 1 · Session todos (create + complete)

**Goal:** Agent uses Session todos MCP; UI **Session todos** accordion shows the same list.

| # | You do | Expected |
|---|--------|----------|
| 1 | New chat tab; keep **Session todos** MCP enabled. | **Session todos** row: *No open todos* until items exist. |
| 2 | Send: *“Add three todos for this chat tab: buy milk, call Alex, finish the walkthrough doc. Use the session todo tools, not prose only.”* | Tool activity mentions `todo_add` (or multiple adds). |
| 3 | Open **Session todos** (chevron). | Three items, status **open**. |
| 4 | Send: *“Mark ‘buy milk’ completed and set ‘call Alex’ to in progress.”* | `todo_set_status` (or equivalent) in tool activity. |
| 5 | Refresh **Session todos** panel (collapse/expand or new message). | Milk **done** (hidden from open list); Alex **active**; third still open. |
| 6 | **ECAN lab → Sessions** → pick this **chat tab**. **Todos** tab. | Same titles/statuses as Chat. |

**Shorter prompt (if model already knows tools):** *“Remind me to buy milk, call Alex, and finish the doc on this tab.”* then *“Mark buy milk done.”*

---

## 2 · Delegate a task to a sub-agent tab

**Goal:** Parent triggers `delegation_request_tab`; child tab opens, runs brief, returns to parent.

| # | You do | Expected |
|---|--------|----------|
| 1 | Parent tab: enable **Session delegation** (+ **Session todos** optional). | Tools row includes delegation server. |
| 2 | Send: *“Delegate to a sub-tab: title ‘Time check’, task brief ‘Use the Time MCP to tell me the current UTC time in one short paragraph, then stop.’ Use delegation_request_tab; do not invent a rogue spawn tool.”* | Parent may plan briefly; then `delegation_request_tab` in tool activity. |
| 3 | Watch tabs. | New tab (e.g. **Time check**); router switches to child; user bubble shows **task brief**. |
| 4 | Wait for child stream. | Child uses **Time** (if in child scope); assistant answer with UTC/time. Banner: delegated from parent · scopes locked. |
| 5 | Child should call `delegation_submit_result` or you complete per UI. | Toast / switch back to **parent** tab; success message optional. |
| 6 | Parent tab: ask *“What did the sub-tab report?”* | Parent can summarize from ledger/delegation result (no need to re-paste child text). |
| 7 | **ECAN lab → Sessions** → parent tab → **Ledger**. | Events such as `delegation_requested` / `delegation_completed`. |

**If nothing happens:** Sub-agent policy blocked brief, judge hold on parent, or HA catalog missing delegation MCP competence — check Chat error banner and **ECAN lab → Configuration**.

---

## 3 · RAG grounded answer

**Goal:** Retrieval uses attached knowledge; footnote names datasets.

| # | You do | Expected |
|---|--------|----------|
| 1 | **Knowledge**: all attached datasets on; **Use retrieval** on. | Summary e.g. *All N datasets*. |
| 2 | Send: *“What is Big Brain’s ingestion copilot in one sentence? Use my indexed docs only.”* | Answer grounded in guide content; footer **Excerpts from:** names dataset(s). |
| 3 | Turn off one dataset in **Knowledge**, repeat. | Footnote shows fewer datasets searched; answer may change or say no match. |

---

## 4 · MCP smoke (Time)

**Goal:** Tool loop without ECAN ceremony.

| # | You do | Expected |
|---|--------|----------|
| 1 | Enable only **Time** (or Time + todos). | Tools summary reflects selection. |
| 2 | Send: *“What time is it in America/Denver?”* | `time` / Time MCP in tool activity; concise answer. |

---

## 5 · ECAN per-turn indicators (optional)

**Goal:** See plane manifest footer on assistant messages.

| # | You do | Expected |
|---|--------|----------|
| 1 | ECAN reference **on**; send any short message with MCP or RAG. | After stream ends: expandable **cognition offload**, **savings** + **audit risk** chips under assistant bubble. |
| 2 | Tab strip under tab title. | Micro labels (savings / risk) after at least one assistant turn with manifest. |
| 3 | **ECAN lab → Turn trace** → this tab → latest turn. | Checkpoint + todo delta + ledger slice. |

---

## 6 · Catalog + high-assurance (optional)

**Goal:** Signed competences gate tools/datasets.

| # | You do | Expected |
|---|--------|----------|
| 1 | **ECAN lab → Configuration**: assurance **high-assurance**. | Effective card shows HA. |
| 2 | **Catalog**: MCP + dataset rows **Linked** to live servers/data. | No orphan warnings for your seed ids. |
| 3 | Chat turn with MCP. | Pre-turn fails with clear error if server unsigned; succeeds when catalog matches. |

---

## 7 · NCP benchmark arm (optional)

**Goal:** Compare arms when benchmark mode is on.

| # | You do | Expected |
|---|--------|----------|
| 1 | **ECAN lab → Configuration**: NCP benchmark mode **on**; disable “apply every turn” if you want per-tab arm. | **NCP benchmark arm** accordion on Chat. |
| 2 | Same question twice: arm **a**, then **ecan**. | Arm **a**: little or no ECAN footer; arm **ecan**: manifest + indicators. |
| 3 | **ECAN lab → Reports**. | Turn rows for this tab. |

---

## 8 · Combined flow (todos → delegate)

**Goal:** End-to-end “plan then hand off.”

| # | You do | Expected |
|---|--------|----------|
| 1 | *“Add a todo: ‘Research cover crops from my books dataset in a sub-tab’.”* | Todo visible in panel. |
| 2 | *“Delegate that work: child title ‘Cover crops’, brief ‘Search my attached datasets for cover crops and return three bullet facts.’”* | Child tab; scoped datasets from manifest. |
| 3 | When child finishes, parent: *“Mark the cover-crops todo completed.”* | Todo status updates; Sessions view consistent. |

---

## Quick troubleshooting

| Symptom | Check |
|---------|--------|
| No tool calls | **Use MCP tools** off or no servers selected; LLM not running. |
| Todos never appear | **Session todos** not enabled for tab; model answered in prose only — re-ask with “use todo tools”. |
| Delegation no new tab | **Session delegation** off; WebSocket connected; sub-agent policy / judge hold. |
| HA 400 before stream | **Catalog** competence for that MCP/dataset; assurance profile. |
| Empty turn trace | Chat on tab first (ECAN on); pick turn in **ECAN lab → Turn trace**. |

---

## Scripted checks (after manual walks)

```bash
npm run eval:ecan
npm run eval:rag    # needs ingested data
npm run eval:ncp -- --live   # optional; needs BB_NCP_BENCHMARK_MODE + LLM
```