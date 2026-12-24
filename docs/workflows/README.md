# HomeStudio Workspace Skills & Workflows

Antigravity discovers project skills automatically from `.agents/skills/<name>/SKILL.md` by walking up from the working directory to the repository root (`homestudio/`). Open `homestudio/` as the workspace so these skills are discovered.

## How to Invoke
- If your Antigravity client exposes workspace skills as slash commands, invoke them with `/<name>` (for example, `/home-build`).
- Otherwise, ask the agent directly in chat: `"Run the home-build skill"` (or reference the skill file path below).

## Available Actions

| Action | Skill File | Purpose |
| --- | --- | --- |
| `home-build` | [SKILL.md](../../.agents/skills/home-build/SKILL.md) | Read the specification and build the next incomplete milestone, run its checks, and update build status. |
| `home-scene` | [SKILL.md](../../.agents/skills/home-scene/SKILL.md) | Review the shared scene schema, geometry, coordinate conversions, and 2D/3D synchronization; fix defects and add regression tests. |
| `home-editor` | [SKILL.md](../../.agents/skills/home-editor/SKILL.md) | Implement or repair editor tools, selection, snapping, transforms, clipboard, undo, and redo. |
| `home-render` | [SKILL.md](../../.agents/skills/home-render/SKILL.md) | Improve 3D geometry, materials, lighting, camera controls, walkthrough collision, and rendering performance. |
| `home-catalog` | [SKILL.md](../../.agents/skills/home-catalog/SKILL.md) | Add or update validated furniture, fixture, material, and landscape assets with licensing records. |
| `home-test` | [SKILL.md](../../.agents/skills/home-test/SKILL.md) | Run unit, integration, end-to-end, and build checks; fix failures and report results. |
| `home-visual` | [SKILL.md](../../.agents/skills/home-visual/SKILL.md) | Open the running app in a browser at desktop (`1440x900`) and mobile (`390x844`), exercise the editor, and fix visual or interaction defects. |
| `home-security` | [SKILL.md](../../.agents/skills/home-security/SKILL.md) | Audit authorization, uploads, input validation, secrets, CSRF, and cross-user project isolation; add regression tests. |
| `home-resume` | [SKILL.md](../../.agents/skills/home-resume/SKILL.md) | Read build status and current workspace changes, then continue the highest-priority unfinished task. |
| `home-release` | [SKILL.md](../../.agents/skills/home-release/SKILL.md) | Verify the release checklist, local startup, documentation, and deployment configuration without deploying publicly. |
