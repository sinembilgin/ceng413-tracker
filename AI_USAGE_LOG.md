## AI Usage Log — Projects and Epics (FR-01–04)

### Contributor
- **Name:** Sinem Bilgin
- **Course:** CENG413 Software Quality
- **Assigned Module:** Projects and Epics (FR-01–04)
- **AI Tools:** Gemini and Claude (Anthropic)

### Purpose of AI Usage
Gemini and Claude were used as technical collaborators for reviewing project structure, planning `Dockerfile` hardening, drafting `README.md` documentation, and checking deployment/verification steps. All changes were applied and verified manually.

### AI-Assisted Development Activities
| Activity | AI Assistance | Verification |
| :--- | :--- | :--- |
| Project analysis | Reviewed repository hierarchy, routes, and `README.md` structure | Cross-checked against local files in `~/Desktop/tracker` |
| Backend & frontend review | Discussed Projects and Epics scope and integration points | Verified via `npm test` and manual UI checks |
| Docker hardening | Planned `node:22.21-bookworm-slim` pinning, `CACHE_BUST`, and `--only-upgrade login passwd` in `Dockerfile` | Inspected `git diff Dockerfile`, committed `b2bc63e`, and checked VibeHub build/scan status |
| Documentation | Drafted `README.md` section and placement updates | Verified diff and pushed `9fef4c7` to `origin/main` |
| Pre-presentation check | Prepared live deployment and demo-mode verification checklist | Verified `origin/main` sync and working tree cleanliness |

### Example Prompts
- Review the `Dockerfile` diff for upgrading `login` and `passwd` (`CVE-2026-150246`) without a paid agent subscription.
- Provide the `Projects and Epics (FR-01–04)` section for `README.md` and keep the working tree clean after pulling `83cbd00`.
- Outline pre-presentation VibeHub deployment and demo-mode checks.

### Human Contribution and Verification
AI suggestions were applied and validated manually in the local macOS terminal (`~/Desktop/tracker`):
- Worked on `main` (`origin/main`) and kept the repository state clean after `git pull --rebase`/merge updates.
- Applied and reviewed `Dockerfile` and `README.md` edits manually.
- Ran automated tests locally with `npm test`.
- Pushed `Dockerfile` hardening (`b2bc63e`) and `README.md` updates (`9fef4c7`) to GitHub.
- Checked VibeHub deployment readiness and demo-mode behavior prior to presentation.

### Verification Results
- **Total automated tests:** 24 (across 6 suites)
- **Passed:** 24
- **Failed:** 0
- **Projects and Epics tests:** Passed
- **Git working tree check:** Clean (`nothing to commit, working tree clean`)
- **Docker / CVE check:** `Dockerfile` updated (`b2bc63e`); live VibeHub scan status noted for presentation (including whether upstream packages have a published fix)

### Limitations and Responsibility
AI-generated commands and diffs were not trusted blindly; every change was inspected with `git diff` and verified with `npm test` before pushing. The contributor remains responsible for the submitted implementation, security notes, and presentation explanations.

### Example of an AI Mistake and Correction
During `README.md` updates, placing the `Projects and Epics` section at the very top of the file made the rendered document awkward compared to the project header and existing module sections. The issue was caught during review, the duplicate bottom copy was removed, and the section was repositioned (`9fef4c7`) with `git diff` verification.

---

## AI Usage Log — Projects and Epics (FR-01–04)

### Contributor
- **Name:** Sinem Bilgin
- **Course:** CENG413 Software Quality
- **Assigned Module:** Projects and Epics (FR-01–04)
- **AI Tools:** Gemini and Claude (Anthropic)

### Purpose of AI Usage
Gemini and Claude were used as technical collaborators for reviewing project structure, planning `Dockerfile` hardening, drafting `README.md` documentation, and checking deployment/verification steps. All changes were applied and verified manually.

### AI-Assisted Development Activities
| Activity | AI Assistance | Verification |
| :--- | :--- | :--- |
| Project analysis | Reviewed repository hierarchy, routes, and `README.md` structure | Cross-checked against local files in `~/Desktop/tracker` |
| Backend & frontend review | Discussed Projects and Epics scope and integration points | Verified via `npm test` and manual UI checks |
| Docker hardening | Planned `node:22.21-bookworm-slim` pinning, `CACHE_BUST`, and `--only-upgrade login passwd` in `Dockerfile` | Inspected `git diff Dockerfile`, committed `b2bc63e`, and checked VibeHub build/scan status |
| Documentation | Drafted `README.md` section and placement updates | Verified diff and pushed `9fef4c7` to `origin/main` |
| Pre-presentation check | Prepared live deployment and demo-mode verification checklist | Verified `origin/main` sync and working tree cleanliness |

### Example Prompts
- Review the `Dockerfile` diff for upgrading `login` and `passwd` (`CVE-2026-150246`) without a paid agent subscription.
- Provide the `Projects and Epics (FR-01–04)` section for `README.md` and keep the working tree clean after pulling `83cbd00`.
- Outline pre-presentation VibeHub deployment and demo-mode checks.

### Human Contribution and Verification
AI suggestions were applied and validated manually in the local macOS terminal (`~/Desktop/tracker`):
- Worked on `main` (`origin/main`) and kept the repository state clean after `git pull --rebase`/merge updates.
- Applied and reviewed `Dockerfile` and `README.md` edits manually.
- Ran automated tests locally with `npm test`.
- Pushed `Dockerfile` hardening (`b2bc63e`) and `README.md` updates (`9fef4c7`) to GitHub.
- Checked VibeHub deployment readiness and demo-mode behavior prior to presentation.

### Verification Results
- **Total automated tests:** 24 (across 6 suites)
- **Passed:** 24
- **Failed:** 0
- **Projects and Epics tests:** Passed
- **Git working tree check:** Clean (`nothing to commit, working tree clean`)
- **Docker / CVE check:** `Dockerfile` updated (`b2bc63e`); live VibeHub scan status noted for presentation (including whether upstream packages have a published fix)

### Limitations and Responsibility
AI-generated commands and diffs were not trusted blindly; every change was inspected with `git diff` and verified with `npm test` before pushing. The contributor remains responsible for the submitted implementation, security notes, and presentation explanations.

### Example of an AI Mistake and Correction
During the `CVE-2026-150246` hardening pass on `Dockerfile`, relying solely on an automated package upgrade assumption was not enough to confirm whether the vulnerability actually cleared in the base image. The issue was caught during review by inspecting the build output and separating the Docker patch (`b2bc63e`) from the documentation updates (`9fef4c7`), then re-verifying the repository state with `npm test` and noting the live VibeHub scan status for the presentation.
