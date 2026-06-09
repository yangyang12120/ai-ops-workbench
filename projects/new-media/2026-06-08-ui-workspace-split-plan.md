# New Media UI Workspace Split Implementation Plan

> **For Codex:** REQUIRED SUB-SKILL: use the project skill loop, new-media UI guardrails, and verification-before-completion before reporting done.

## Goal

Turn the current single long new-media pipeline page into a clearer creator workspace without adding task-card overhead. The page should feel like a real solo-operator workflow: find material, turn it into content, schedule publishing, review performance, and reuse the result for second topics.

## Design Direction

- Keep one deployable frontend and one `PipelineView.vue` entry for now.
- Add a focus workspace layer before extracting components.
- Preserve all existing store actions and backend routes.
- Make tabs switch the visible work context instead of adding another task-management system.
- Keep strong links between related tools: material to brief, brief to schedule, schedule to review, review to second topic.

## Phase 1 - Focus Workspace Shell

Files:

- `wechat-mp-rpa-ui/src/components/PipelineView.vue`

Tasks:

- Add top-level workspace tabs: overview, material research, content creation, schedule publishing, review growth, assets distribution.
- Add overview cards that summarize each work area and jump into the related workspace.
- Hide detailed sections outside the active workspace with `v-show`, preserving component state and existing forms.
- Update scroll helpers so automatic next actions switch to the correct workspace before scrolling.
- Add responsive styling and intentional motion for the workspace shell.

Verification:

- `npm run build` from `wechat-mp-rpa-ui`
- `git diff --check`
- `scripts/check-project-scope.ps1 -Scope new-media -Staged`

## Phase 2 - Internal Component Boundaries

After Phase 1 is stable, extract only the most independent visual groups:

- `pipeline/MaterialResearchWorkspace.vue`
- `pipeline/ContentCreationWorkspace.vue`
- `pipeline/PublishScheduleWorkspace.vue`
- `pipeline/ReviewGrowthWorkspace.vue`
- `pipeline/AssetDistributionRail.vue`

Keep `PipelineView.vue` as the orchestration layer until the workflow proves stable.

### Phase 2a - Shell Component Extraction

Implemented first because it is the safest boundary:

- `pipeline/PipelineWorkspaceNav.vue`
- `pipeline/PipelineOverviewGrid.vue`

These components own the new workspace shell and overview cards from Phase 1. The high-coupling business sections remain in `PipelineView.vue` until their props/events can be split without scattering store actions across many files.

### Phase 2b - Review Growth Extraction

Implemented next because the review-growth panel has a clean boundary:

- `pipeline/ReviewGrowthWorkspace.vue`

This component owns the second-topic candidate list and empty state. `PipelineView.vue` still owns the store mutation through `createSecondTopic`, while the component emits `create` with the selected candidate and whether it should become a Brief.

### Phase 2c - Asset Distribution Extraction

Implemented after review growth because the right rail has a clear presentation boundary:

- `pipeline/AssetDistributionRail.vue`

This component owns the visual distribution card and follow-up enhancer card. `PipelineView.vue` still owns the real actions: cover generation, visual strategy execution, follow-up product exports, creator enhancer runs, and settings persistence.

## Phase 3 - Workflow Link Polish

- Add stronger "send to next step" actions between workspaces.
- Show source lineage on generated briefs and second-topic drafts.
- Add empty states that suggest the next practical action instead of generic placeholders.
- Add lightweight visual progress between material, brief, schedule, publish, review, and reuse.

### Phase 3a - Workflow Progress Thread

Implemented first because it improves page logic without adding task-card overhead:

- `pipeline/PipelineWorkflowProgress.vue`

This component renders a clickable chain for material, Brief, main draft, platform split, schedule, review, and second-topic reuse. It uses existing store data only and emits workspace selection back to `PipelineView.vue`.

### Phase 3b - Handoff Guidance

Implemented as an enhancement inside the progress thread to avoid adding another task-card system:

- `pipeline/PipelineWorkflowProgress.vue`

The component now derives the first unfinished step from the workflow chain and renders a compact handoff panel. It explains what is ready, what should move next, and emits the existing workspace selection action for the suggested step.

### Phase 3c - Review Source Lineage

Implemented inside the review-growth component using existing candidate data only:

- `pipeline/ReviewGrowthWorkspace.vue`

Second-topic candidates now show a compact source lineage: original review source, review score, engagement rate, and destination platform. The empty state also lists the concrete prerequisites for generating candidates: mark published, fill metrics, and choose a reuse action.

## Phase 4 - Visual Refinement

- Keep the existing glass/operations atmosphere, but reduce vertical density.
- Use sticky workspace context, gradient section headers, and subtle reveal motion.
- Tune mobile layout so tabs become horizontal chips and dense cards stack cleanly.

### Phase 4a - Sticky Workspace Compass

Implemented in the workspace navigation component:

- `pipeline/PipelineWorkspaceNav.vue`

The workspace switcher now reads more like a compact compass: a subtle beam layer, active-state dot, calmer sticky surface, reduced-motion handling, and mobile horizontal chips with hidden scrollbars. It improves orientation without adding another panel or route.

### Phase 4b - Overview Density Pass

Implemented in the overview grid component:

- `pipeline/PipelineOverviewGrid.vue`

The overview now has a stronger primary entry for material research and tighter secondary cards for schedule, review, compose, and assets. The component also adds lighter hover polish, reduced-motion handling, and mobile full-width touch targets without changing the underlying workspace actions.

### Phase 4c - Workflow Thread Density Pass

Implemented in the workflow progress component:

- `pipeline/PipelineWorkflowProgress.vue`

The workflow thread now has a lighter background texture, slimmer progress line, tighter step cards, reduced-motion handling, hidden mobile scrollbars, and a more directional handoff strip. This keeps the progress chain visible without making it feel like another heavy dashboard block.

### Phase 4d - Review Candidate Polish

Implemented in the review-growth component:

- `pipeline/ReviewGrowthWorkspace.vue`

Second-topic candidates now have clearer score hierarchy, a compact reuse indicator, stronger primary/secondary actions, reduced-motion handling, and mobile full-width action buttons. The change keeps all candidate generation logic unchanged and only improves readability and touch behavior.

### Phase 4e - Asset Rail Polish

Implemented in the asset distribution rail:

- `pipeline/AssetDistributionRail.vue`

The cover preview now has a lightweight readiness badge and calmer inner frame. Visual channel rows and follow-up product rows gain clearer readiness rails, hover polish, reduced-motion handling, and preserved mobile touch targets. Existing cover generation, visual strategy, and follow-up export actions remain unchanged.

### Phase 4f - Compose Studio Readiness

Implemented in the main pipeline compose studio:

- `PipelineView.vue`

The compose workspace now starts with a lightweight Brief readiness panel. It shows the current completion percentage, the next missing input, and six practical checkpoints for source, topic, angle, audience, fact boundary, and risk level. The same pass preserves the new media AI strategy context and tightens mobile touch/overflow behavior so the creation form reads as one guided workflow instead of a long field stack.

### Phase 4g - Compose Readiness Boundary

Implemented as the first content-creation component seam:

- `pipeline/ComposeReadinessPanel.vue`
- `PipelineView.vue`

The Brief readiness UI is now extracted from the main pipeline file into a focused presentational component. `PipelineView.vue` still owns the readiness data and real actions, while the component only renders the guided status, missing input, and material/research actions. This reduces compose workspace density without changing generation, material, or backend behavior.

## Current First Step

Implement Phase 1 only. This keeps risk low, avoids backend changes, and directly fixes the pain point that one page has too many blocks at once.
