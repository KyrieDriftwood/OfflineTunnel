Title: Offline IFC tunnel lifecycle prototype
Status: ready-for-agent
Labels: ready-for-agent

## Problem Statement

Tunnel teams need a practical offline field workflow for lifecycle data capture around a tunnel alignment. Today, data collection across phases (Injektering, Kartering, Besiktning, Underhall) is fragmented, alignment context is fragile, and handoff to the bestallare for formal validation/merge is inconsistent.

The team needs one semi-graphical app that always anchors work to the same IFCAlignment logic, supports field-first operation without users/authentication infrastructure, and produces merge-ready delivery artifacts that can be checked by IDS outside the app.

## Solution

Build an offline-first, five-tab web application with one shared geometric backbone:

- Geometry
- Injektering
- Kartering
- Besiktning
- Underhall

The app starts with a local Master IFC gate. No tab is accessible until a valid local IFC context exists. If no Master IFC exists, the app imports XML alignment, converts to IFCAlignment, and creates a minimal local IFC 4.4 Master.

The loaded Master IFC is read-only in v1. Field work creates a separate local delta IFC artifact containing only new/changed information tied to alignment. Merge to a new master remains outside the app (bestallare process, IDS-driven checks).

All phase UIs use the same line/alignment logic, while each phase keeps phase-specific forms and fields.

## User Stories

1. As a field engineer, I want to start on a clean white start screen, so that I can select a Master IFC before any work begins.
2. As a field engineer, I want the app to block access to all tabs until a valid local IFC exists, so that I cannot accidentally work without geometry context.
3. As a field engineer, I want to load a local Master IFC file, so that I can continue work from an existing baseline.
4. As a field engineer, I want clear feedback when an IFC is invalid or unreadable, so that I can immediately choose another file.
5. As a field engineer, I want to add my own IFC when no Master is available, so that I can still proceed in offline scenarios.
6. As a field engineer, I want to import XML alignment when no IFC exists, so that the app can bootstrap the project baseline.
7. As a field engineer, I want XML to be used only for conversion to IFCAlignment, so that runtime logic stays IFC-native.
8. As a field engineer, I want the app to create a minimal IFC 4.4 Master after XML conversion, so that all later work uses one standard format.
9. As a field engineer, I want the Master IFC to remain read-only, so that baseline integrity is preserved in v1.
10. As a field engineer, I want all my new work saved in a separate local delivery file, so that bestallare can review/merge independently.
11. As a bestallare, I want the delivered file to be a delta IFC, so that only new and changed data needs review.
12. As a bestallare, I want each delta to include Master fingerprint metadata, so that I can verify source compatibility before merge.
13. As a bestallare, I want unverified deltas to carry an explicit unverified flag, so that risk is visible in validation workflows.
14. As a bestallare, I want unverified deltas to include a machine-readable reason code, so that IDS/rules engines can route failures.
15. As a field engineer, I want five lifecycle tabs (Geometry, Injektering, Kartering, Besiktning, Underhall), so that I can work by phase with one consistent tool.
16. As a field engineer, I want all tabs to share one line/orientation logic, so that stationing and positioning behave consistently.
17. As a field engineer, I want only one phase to be writable at a time, so that I reduce accidental cross-phase editing.
18. As a field engineer, I want phase switching to block when there are unsaved changes, so that I do not lose work.
19. As a field engineer, I want Geometry tab to either unfold from imported IFC or generate type section from text, so that I can establish the 2D base in both real and bootstrap scenarios.
20. As a field engineer, I want tabs 2-5 to derive 2D context from Geometry output, so that every phase refers to the same unfolded tunnel view.
21. As a field engineer, I want to create records from plan, section, or text, so that I can use the fastest input mode in the tunnel.
22. As a field engineer, I want inputs outside the unfolded tunnel to be ignored, so that invalid geometry does not enter the model.
23. As a field engineer, I want stationing to increase along IFCAlignment from 0/000, so that interpretation is deterministic.
24. As a field engineer, I want click-to-station mapping to project to nearest point on active alignment, so that spatial positioning is robust.
25. As a field engineer, I want tie-breaks on equal nearest points to pick the lowest station, so that repeated operations stay deterministic.
26. As a field engineer, I want each record to have one shared core point across plan, section, and text, so that there are no desynchronised positions.
27. As a field engineer, I want first click in plan/section to auto-fill text position, so that typing is minimised.
28. As a field engineer, I want valid text edits to update graphics live, so that visual and textual inputs remain in sync.
29. As a field engineer, I want invalid text to keep the last valid geometry and show inline error, so that accidental typing does not corrupt placement.
30. As a field engineer, I want to select an existing point to inspect coordinates before moving it, so that updates are intentional.
31. As a field engineer, I want movement to require explicit update action, so that selection does not equal modification.
32. As a field engineer, I want no-op updates to keep old position and show no-change warning, so that system behavior is explicit.
33. As a field engineer, I want to remove position only through a dedicated action, so that destructive edits are controlled.
34. As a field engineer, I want position removal to require confirmation, so that accidental removals are reduced.
35. As a field engineer, I want removal confirmation default to confirm (per agreed workflow), so that high-tempo field work stays fast.
36. As a field engineer, I want position deletion to remove the marker from plan/section while keeping minimum record data, so that records remain valid but unpositioned.
37. As a field engineer, I want automatic entry into placement mode after deletion, so that I can quickly place a replacement point.
38. As a field engineer, I want immediate undo of position deletion to be unavailable in v1, so that restore is governed by version/history processes.
39. As a project coordinator, I want no user accounts or user database in v1, so that deployment and usage remain offline-simple.
40. As a project coordinator, I want merge responsibility outside the app, so that governance remains with bestallare workflows.
41. As a project coordinator, I want the app to support prototype behavior across all lifecycle phases, so that phase viability can be validated early.
42. As a project coordinator, I want Injektering to define baseline UX/data contract patterns, so that other phases can follow a consistent structure.

## Implementation Decisions

- Application shape
	- A browser-based semi-graphical application with five persistent lifecycle tabs.
	- Geometry establishes shared spatial context; other tabs consume it with phase-specific UI.

- Data backbone
	- IFCAlignment is the geometric and semantic backbone.
	- All positioning/stationing/projection logic uses one shared line-management core.
	- Phase behavior is implemented as controlled phase-specific hooks on top of shared core rules.

- File and source-of-truth model
	- Offline only; no authentication, no user directory, no remote dependency in core workflow.
	- Local Master IFC is mandatory to enter working views.
	- If absent, XML alignment import bootstraps a minimal IFC 4.4 Master containing alignment baseline data.
	- XML has no authoritative role after conversion.
	- Master IFC remains read-only in v1.

- Delivery/merge model
	- App emits a local IFC delta artifact containing only new/changed records bound to alignment.
	- Merge to new master is external (bestallare responsibility), potentially IDS-governed.
	- Delta carries source fingerprint metadata (hash + master identity metadata when available).
	- If fingerprint cannot be computed, export is allowed with `unverified source` flag.
	- Unverified reason is recorded as a strict technical code in metadata header.
	- Reason code storage is metadata-header only in v1.

- Start flow and gating
	- Entry screen is white and file-first.
	- Invalid IFC blocks access and forces reselection.
	- No productive flow starts before valid local IFC context exists.

- Editable phase model
	- Exactly one active writable phase at a time; others read-only.
	- Phase switches are blocked until pending changes are saved or discarded.

- Positioning and synchronization
	- Allowed registration inputs are plan, section, and text.
	- Inputs outside unfolded tunnel are ignored.
	- Position is represented by one shared core point across modalities.
	- First spatial click populates text position automatically.
	- Valid text edits update spatial views live.
	- Invalid text leaves last valid spatial position unchanged and surfaces inline validation.
	- Selection of existing point is inspection-only until explicit update.
	- Update without valid new position preserves old value and warns.

- Record minimums and deletion
	- Minimum record values are mandatory and non-deletable.
	- Position may be removed only through dedicated delete-position action.
	- Deletion requires confirmation and removes visible marker while retaining minimum record core.
	- After deletion, app enters replacement placement mode automatically.
	- Immediate undo is excluded; restoration belongs to version/history process.

- Domain/lifecycle framing
	- V1 is a prototype spanning lifecycle phases (Injektering, Kartering, Besiktning, Underhall).
	- Injektering is the baseline contract for UX/data interaction patterns.

- Proposed test seam (highest seam, preferred single seam)
	- One orchestration seam: Lifecycle Registration Engine (entry through app-level use-cases).
	- This seam owns: source gating, conversion/bootstrap rules, shared line logic, phase write-lock mode, position synchronization, delta export metadata.
	- Lower modules (parsers/renderers/tab components) are treated as adapters behind this seam and tested mostly through seam-level behavior.

## Testing Decisions

- What makes a good test
	- Validate externally observable behavior from user and integration viewpoints.
	- Avoid asserting internal implementation details, private helpers, or incidental data shapes.
	- Prefer deterministic fixtures for stationing/projection and export metadata outcomes.

- Modules and behavior to test
	- Start-gate behavior: no valid local IFC means no tab access.
	- XML bootstrap behavior: XML alignment import yields minimal IFC 4.4 Master with alignment baseline.
	- Read-only Master enforcement: no direct writes to Master file.
	- Shared line logic behavior across phases: station direction, projection determinism, tie-break behavior.
	- Single writable phase mode and blocked phase-switch on unsaved changes.
	- Position synchronization behavior across plan/section/text, including invalid text handling.
	- Position deletion flow: confirmation, marker removal, unpositioned state, auto-replacement mode.
	- Delta export behavior: changed-data-only scope, fingerprint presence/absence, unverified flag, reason code.

- Prior art approach
	- Behavior-first tests around one high-level seam.
	- Fixture-driven parser/serializer tests for IFC and XML adapters.
	- End-to-end workflow tests for offline field scenarios (load, register, export).

## Out of Scope

- In-app merge into master IFC.
- Any user accounts, identity provider, role model, or permission database.
- Server-side collaboration and concurrent multi-user conflict workflows.
- Automated IDS validation and acceptance inside the app.
- Advanced version-history UX beyond agreed v1 constraints.
- Rich warnings UX for unverified source beyond metadata-only flagging and technical reason coding.
- Full production-depth forms for every lifecycle phase beyond prototype depth.

## Further Notes

- Lifecycle intent is additive over time: the information tree around alignment grows by project phase.
- Delta handoff by file transfer (including email) is an explicit supported operational mode.
- Prototype success criteria should include a field simulation across all phases with real sample files.
- Outstanding follow-up (if needed in next pass): finalize strict reason-code enum and minimal IFC 4.4 field checklist as executable acceptance criteria.
