# ECAN — reply template (guardrails & rogue agents)

Use when someone asks about drift, jailbreaks, subagent spawning, or “who audits the agent?”

---

**Short**

Thanks for reading the spec. ECAN’s answer isn’t “a longer system prompt.” The generative model sits on **P0 (lexical) only**—it proposes structured **CompetencePrograms** and final prose; it does **not** own execution, working-memory writes, or infrastructure.

**P4 (assurance)** runs deterministic checks at the **audit** boundaries: schema validation, tool allowlists, signed competence boundaries, and **provenance-tagged OWM** so model-generated goals cannot silently become constraints. Subagent creation is an **orchestration primitive**, not something P0 can invoke if the topology exposes **zero spawn** affordances.

That same separation cuts **wasted tokens** (fewer retry loops and “reasoning about spawning”)—so reliability and **NCP-E** move together. Details: *ECAN Framework Specification v1.1* §§4.4, 6.5–6.6 (draft in repo).

---

**One paragraph (public)**

Prompt guardrails ask a probabilistic model to police itself; ECAN treats that as a systems problem. **SPINE** keeps policy on **P4**, state on **OWM (P3)**, and tools on **P2**—with **CCP audit** gates before execute and before commit. Rogue tool calls, unauthorized spawns, and unverified memory writes are **rejected by the runtime**, not debated in the chat log. Energy efficiency comes from the same design: less context bloat, fewer failed turns, and less compute spent on affordances the agent must not have.

---

**Citation**

Concept DOI (latest published v1.0): https://doi.org/10.5281/zenodo.24703888