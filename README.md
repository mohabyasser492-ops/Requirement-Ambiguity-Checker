# Requirements Ambiguity Checker (RAC)

**[Open the working RAC website](https://mohabyasser492-ops.github.io/Requirement-Ambiguity-Checker/app/)** · [Run the interactive tour](https://mohabyasser492-ops.github.io/Requirement-Ambiguity-Checker/app/demo.html) · [Code guide](https://mohabyasser492-ops.github.io/Requirement-Ambiguity-Checker/app/guide.html)

The hosted app runs the shared review API in a Web Worker and stores a SQLite database in this browser using sql.js and IndexedDB. Sign out to switch roles within the same workspace. Use sample data only. The separate prototype uses local storage. The captioned video records the Node.js server edition with a real SQLite file.

To reproduce the static build, run `npm install --ignore-scripts --no-save sql.js@1.13.0` and `node build-pages.mjs`. The output is in `docs/app/`. The local server below requires no npm install.

[Open the interactive prototype](https://mohabyasser492-ops.github.io/Requirement-Ambiguity-Checker/) · [Watch the captioned demo](https://mohabyasser492-ops.github.io/Requirement-Ambiguity-Checker/video.html) · [View the team branches](https://github.com/mohabyasser492-ops/Requirement-Ambiguity-Checker/branches/all)

Alamein International University · CSE251 Software Engineering · Project bonus

RAC helps a team turn vague English requirements into versioned, approved and testable statements. The application pairs a browser interface with a Node.js API and a real SQLite database.

## Team

| Member | Project area | Branch |
| --- | --- | --- |
| Mohab Yasser Mustafa | Identity and access | team/mohab-identity |
| Fares Ayman Soliman | Ambiguity analysis | team/fares-analysis |
| Malak Ibrahim Anwar | Web interface | team/malak-ui |
| Roaya Aly Elsayed | Acceptance criteria and QA | team/roaya-qa |
| Marwan Reda Ibrahim | Reports and exports | team/marwan-reporting |
| Wessam Mohamed Mohamed | Operations and security | team/wessam-operations |

The names identify the project team. The initial implementation and branch commits were AI-assisted and are attributed to RAC Project Builder. Each member can review their branch and contribute under their own account.

## Run locally

Use Node.js 24 or later. The app uses built-in Node modules and includes the PDF reader locally. No package installation or API key is required.

1. Extract the full ZIP or clone the repository. On Windows, double-click **Start_RAC.cmd**. From a terminal in the project folder, run `node server.js` instead.
2. Open [RAC](http://127.0.0.1:4173/) and click a role. Stay in the same browser profile when switching users. Use **Sign out** between roles.
3. Run `node --test tests/*.test.js` to check the API, domain rules, database, export snapshots, screen templates and prototype. Run `node build.js` to recreate the offline prototype in `dist/`.
4. Stop the server with Ctrl+C. Local data remains in `data/rac.sqlite`. Use `RAC_DB` to choose another database file, `HOST` to select the bind address or `PORT` to change the port.

| Local page | Purpose |
| --- | --- |
| [Application](http://127.0.0.1:4173/) | Real API and SQLite workspace |
| [Prototype](http://127.0.0.1:4173/prototype) | Interactive local-storage version with reset |
| [Live demonstration](http://127.0.0.1:4173/demo) | Runs the six-role workflow on a fresh, separate SQLite workspace. Optional browser tab recording |
| [Video](http://127.0.0.1:4173/video) | Captioned video rendered from a test run, with a simplified layout |
| [Code guide](http://127.0.0.1:4173/docs) | Follow the service calls, data model and queries |

## Demonstration accounts

Choose a tile or sign in manually. Each demo email uses the sample password `Review2026!`. These fictional users are separate from the student team.

| Role | Demo email | Main actions |
| --- | --- | --- |
| Analyst | analyst@rac.test | Import text, resolve findings, assign tasks, compare versions and submit |
| Stakeholder | stakeholder@rac.test | Inspect comments and approve or reject the exact version |
| QA | qa@rac.test | Generate, edit, validate and approve Given/When/Then criteria |
| Developer | developer@rac.test | Link business, customer and functional requirements |
| Project Manager | manager@rac.test | Manage projects, inspect quality, export and review the audit trail |
| Administrator | admin@rac.test | Manage users’ project roles, configure rules, inspect jobs and view database rows |

## Reproduce an end-to-end review

1. As Analyst, open **New analysis**, paste “The portal shall load reports quickly.” and run the analysis. The seeded workspace assigns REQ-007. The queue advances when the client polls.
2. In **Findings**, accept the proposed two-second limit. Compare v1 and v2 in **Version history**, return to the record and request approval. High-severity rejections require a reason. Open or deferred findings block submission.
3. Sign in as Stakeholder. Approve v2 in **Approvals**.
4. As QA, select REQ-007 in **Acceptance criteria**, generate a draft, refine the three fields and validate it. Try exporting the new record while its trace links are missing.
5. As Developer, open **Traceability** and save BR-02, CR-QA-01 and FR-13 for REQ-007.
6. As Project Manager, select that version in **Exports** and download PDF or CSV. Each snapshot remains independent of later revisions.
7. As Administrator, open **Database** in another tab in the same browser. Keep this account active. In the first tab import one more requirement. The SQL view refreshes every two seconds. Check **Audit history** to see what changed.

## Implementation map

| PM2 responsibility | Source | Behavior |
| --- | --- | --- |
| S1 web interface | `public/app.js`, `public/styles.css` | Six home pages, forms, filtering, document parsing, downloads |
| S2 API and S3 identity | `server.js`, `src/api.js` | HTTP handling, session tokens, demo password verification, lockout, role checks |
| S4 projects and S5 ingestion | `src/domain.js` | Project roles, archive, text validation, numbered records |
| S6 analysis and S7 rules | `scan`, `work`, `metrics` | Literal phrase matches, offsets, suggestions and weighted quality |
| S8 review and S9 criteria | `act`, `revise`, `criterion` | Decisions, comments, assignment, baseline and test scenarios |
| S10 trace and S11 operations | `gaps`, `audit`, `reminders`, SQL views | Export readiness, event history, jobs and notifications |

The PM2 responsibilities share one deployable application. The schema in `drizzle/0000_rac.sql` stores each workspace in one versioned row. Read-only SQL views expose requirements and audit events. Separate session and workspace cookies isolate the normal app from the live walkthrough. A stale write fails the conditional revision update.

## Scope and deployment

- Use sample data only. This course demonstration uses local demo authentication, in-app notifications and rule-based suggestions. University SSO, external email delivery, independent cloud services and a shared multi-browser tenant are outside this build. Each browser profile has its own workspace. The six demo identities share that workspace. Cookies expire after 30 days and sign-in sessions after eight hours.
- The browser extracts text from DOCX, TXT and PDFs with a text layer. Scans of paper need manual transcription. Imports allow up to 10 MB, 20,000 words and 100 paragraphs. Demo workspace data is capped at 1.85 MB. PDF output targets English text. Review suggested measurements with stakeholders.
- The included [Render Blueprint](https://render.com/docs/blueprint-spec) runs the same Node server on a free service. The [free filesystem](https://render.com/docs/free) resets on spin-down, restart or redeployment. Keep a local copy for durable records.
- To record the actual browser tour, use a recent desktop browser at localhost or HTTPS. Open **Live demo**, choose **Record this tab** and select only the RAC tab. The walkthrough writes to a separate demo database workspace. The resulting video includes captions and no microphone audio.
- The standalone prototype uses browser storage and can be reset from the sign-in screen. A browser preview that blocks JavaScript or local storage will need the downloaded HTML opened directly or the hosted `/prototype` route.

## Third-party library

PDF.js 5.6.205 is distributed under the Apache License 2.0. See `vendor/LICENSE-PDFJS` for the license.

