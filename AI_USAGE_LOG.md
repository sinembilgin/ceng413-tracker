# AI Usage Log

## Contributor

- Name: Zeynep Deniz Yaşlı
- Course: CENG413 Software Quality
- Assigned Module: Test Cases (FR-09–13)
- AI Tool: ChatGPT

## Purpose of AI Usage

ChatGPT was used as a development assistant during the implementation, testing, debugging, and documentation of the Test Cases module.

## AI-Assisted Development Activities

| Activity | AI Assistance | Verification |
|----------|---------------|--------------|
| Project analysis | Understanding the existing project structure and requirements | Reviewed existing source code and project documentation |
| Backend development | Generating and explaining Test Cases API routes | Tested API functionality |
| Database integration | Designing PostgreSQL storage and requirement relationships | Verified database tables and stored records |
| Frontend development | Creating test case forms, filters, and step management controls | Performed manual browser testing |
| Test case copying | Implementing independent test case and step IDs | Verified that editing a copy does not change the original |
| Automated testing | Generating test scenarios and test code | Executed the test suite locally |
| Debugging | Identifying syntax, formatting, and integration issues | Ran syntax checks and regression tests |
| Documentation | Preparing README and updating project documentation | Compared documentation with implemented functionality |

## Example Prompts

The following are representative summaries of the prompts used during development:

- Explain the existing project structure and help me implement my assigned module.
- Help me implement test cases linked to existing requirements.
- Implement ordered test steps with actions and expected results.
- Implement test case copying with independent IDs.
- Help me write automated tests for the Test Cases module.
- Explain how to test PostgreSQL integration and data persistence.
- Review the code without changing other team members' functionality.
- Help me document the implemented features.

## Human Contribution and Verification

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

## Verification Results

- Total automated tests: 11
- Passed: 11
- Failed: 0
- Test Cases module tests: 7
- In-memory storage testing: Passed
- PostgreSQL testing: Passed
- Database persistence testing: Passed
- JavaScript syntax check: Passed
- Git whitespace check: Passed

## Limitations and Responsibility

AI-generated code and explanations were not assumed to be correct without verification.

AI assistance was used within the scope of the assigned Test Cases module and its required integration with existing features.

The contributor remains responsible for understanding, testing, and explaining the submitted implementation.

## Example of an AI Mistake and Correction

During development, an AI-assisted code modification accidentally removed part of an existing error-handling block in the Requirements API.

The issue was identified during code review. The missing error-handling block was restored, and the affected code was checked again.

JavaScript syntax validation and regression testing were performed after the correction. All 11 automated tests passed.

This demonstrated the importance of reviewing AI-generated changes and verifying that existing functionality remains unaffected.