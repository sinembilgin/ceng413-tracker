# AI Usage Log

## Contributor
- Name: Zeynep Deniz Yaşlı
- Course: CENG413 Software Quality
- Assigned Module: Test Cases (FR-09–13)
- AI Tool: ChatGPT

### Purpose of AI Usage
ChatGPT was used as a development assistant during the implementation, testing, debugging, and documentation of the Test Cases module.

### AI-Assisted Development Activities
| Activity | AI Assistance | Verification |
| :--- | :--- | :--- |
| Project analysis | Understanding the existing project structure and requirements | Reviewed existing source code and project documentation |
| Backend development | Generating and explaining Test Cases API routes | Tested API functionality |
| Database integration | Designing PostgreSQL storage and requirement relationships | Verified database tables and stored records |
| Frontend development | Creating test case forms, filters, and step management controls | Performed manual browser testing |
| Test case copying | Implementing independent test case and step IDs | Verified that editing a copy does not change the original |
| Automated testing | Generating test scenarios and test code | Executed the test suite locally |
| Debugging | Identifying syntax, formatting, and integration issues | Ran syntax checks and regression tests |
| Documentation | Preparing README and updating project documentation | Compared documentation with implemented functionality |

### Example Prompts
The following are representative summaries of the prompts used during development:
- Explain the existing project structure and help me implement my assigned module.
- Help me implement test cases linked to existing requirements.
- Implement ordered test steps with actions and expected results.
- Implement test case copying with independent IDs.
- Help me write automated tests for the Test Cases module.
- Explain how to test PostgreSQL integration and data persistence.
- Review the code without changing other team members' functionality.
- Help me document the implemented features.

### Human Contribution and Verification
AI-generated suggestions were applied to the local project and verified through practical testing.
My contribution included:
- Working on a separate Git branch.
- Applying and reviewing code changes in Visual Studio Code.
- Running the application locally.
- Creating and editing test cases through the user interface.
- Testing requirement linkage, filtering, copying, and step reordering.
- Running automated tests.
- Testing PostgreSQL integration using Docker.
- Verifying data persistence after a database container restart.
- Checking that existing Projects, Epics, and Requirements tests continued to pass.

### Verification Results
- Total automated tests: 11
- Passed: 11
- Failed: 0
- Test Cases module tests: 7
- In-memory storage testing: Passed
- PostgreSQL testing: Passed
- Database persistence testing: Passed
- JavaScript syntax check: Passed
- Git whitespace check: Passed

### Limitations and Responsibility
AI-generated code and explanations were not assumed to be correct without verification.
AI assistance was used within the scope of the assigned Test Cases module and its required integration with existing features.
The contributor remains responsible for understanding, testing, and explaining the submitted implementation.

### Example of an AI Mistake and Correction
During development, an AI-assisted code modification accidentally removed part of an existing error-handling block in the Requirements API.
The issue was identified during code review. The missing error-handling block was restored, and the affected code was checked again.
JavaScript syntax validation and regression testing were performed after the correction. All 11 automated tests passed.
This demonstrated the importance of reviewing AI-generated changes and verifying that existing functionality remains unaffected.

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
