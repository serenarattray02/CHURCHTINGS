# Media Central operations update

Based on bd38761. No deployment, database changes or record imports are required for review.

## Before release

1. Back up the target database. Test in an isolated Supabase copy with the existing workspace, workspace limits and service schedule migrations through 20261217201500. The older setup scripts in this repo alone lack the full operational schema. Verify mc_profiles has removed_at, suspended and additional_departments, and confirm mc_private.mc_manages checks active leadership scope or administrator access. Verify mc_private.mc_active, can_view, mc_is_admin, workspace_change, mc_audit, the roster grants and the response RPC. The latter must allow members to change only their own approved assignments through its existing privileged path. Check that the invitation and onboarding flows set the intended permissions.
2. Apply supabase/migrations/20261218000000_operations.sql once before switching clients. It adds restrictive policies, assignment validation, a unique equipment key and three protected tables. Allow for an equipment table lock. No record backfill. Existing equipment uses MC- followed by its database ID. Equipment with linked plans or publications cannot be moved or deleted while referenced.
3. In staging run tests/schedule.sql and tests/permissions.sql as rollback-only tests with the expected Auth triggers. Verify suspended accounts, a leader with multiple departments, a revoked membership, an invitation and QR sign-in on a phone. Check actual device contrast, screen reader output and the service worker refresh after closing old tabs. Obtain explicit deployment approval before publishing any build.
4. If rollback is needed restore prior client files with a fresh worker cache version. Keep protected tables and rows. Investigate any policy failure before changing access rules.

## Using the update

- Use My Service Schedule for availability, confirmations and upcoming team assignments. Operations Center retains manual assignment and attendance.
- Open Equipment Inventory and expand a passport. QR codes are generated locally for the current origin. Only print labels from the approved permanent domain. Authentication and department access are still required. Manual history stays management-only. Operators can see assigned tasks and their own completion history while assigned. Leaders can review all department completions. Due dates advance from the New York completion date. Pausing stops completions. No notification job runs.
- Technical instructions are plain text. A scoped leader or administrator saves a draft and separately approves it. Unpublish superseded instructions. Ministry Culture uses the latest approved global revision. Unpublishing it reveals the previous approved version. Administrators manage global content. No two-person approval rule is imposed. Onboarding shows approved values when available. No starter content is published.
- Department cards reuse camera.webp. The QR encoder is qrcode-generator 2.0.4, distributed locally under MIT.

## Local verification

Run node tests/invitations.mjs, python tests/browser.py (Playwright and /usr/bin/chromium), and node tests/operations.mjs (install @electric-sql/pglite@0.6.4 in a parent directory). Browser data is mocked. The in-memory PostgreSQL harness models the missing baseline helpers and runs the new migration plus tests/operations.sql. Never run that fixture directly on a shared database.

## Production workspaces • review build based on c97b50c

The release requires supabase/migrations/20261225000000_production.sql after the operations migration. No files or production data are seeded. Before publishing, test on an isolated Supabase copy with the existing private mc-assets bucket, assets_view and assets_write policies, role helpers, membership checks and audit trigger. Check for additional permissive storage policies and previously issued signed links. Back up the database and record current bucket policies. Apply the migration once before the new client. Refresh the PostgREST schema cache if needed and close existing tabs to activate shell v9.

**Asset visibility changes immediately.** All existing files start pending. Arrange a leader review window. In Media Asset Library, check usage instructions and approve each file intended for members. Originals remain available to authorized leaders. The brand page filters this same library. Typography references are documents or images. File types and size limits are unchanged. Never treat the existence of a file as approval. Changing instructions clears approval. Reopen projects referencing an asset before withdrawing it. Versions use new storage paths. Revocation cannot recall downloaded copies.

- Sunday Operations includes Quality Control, Production Handover and Booth Display. Leaders record manual checks and approve only after all five pass. Identify versions in the content label. Editing checks clears approval.
- Leaders send handovers to active department operators. Use separate handovers for independently tracked issues. Only the recipient can acknowledge. Leaders close issues with a resolution. This workflow has no external notifications.
- Resources includes the brand library and Creative Media Project Studio. Leaders assign one creative per project in Graphic Design, Photography or Social Media. Assignees and scoped leaders append revision notes. Leaders upload files through the existing library and select an approved department file as the final deliverable. Reopen to resume revisions.
- Booth mode refreshes every 30 seconds. It displays scoped counts and fixed readiness labels. Creative departments without a readiness record show No update. Escape or Exit display returns to Sunday Operations. This mode runs inside the signed-in session. Use an attended display or a restricted account because it does not lock the device.

Run the local checks described above. tests/operations.mjs also runs tests/production.sql against in-memory PostgreSQL with modeled Supabase roles and storage metadata. Browser tests use mocked network responses. Verify real uploads, approvals, revoked access, concurrent changes and screen-reader navigation in staging. Do not execute fixture scripts against shared databases. For rollback retain access controls and data, restore the prior client with a fresh worker version and keep a leadership approval path available.

## Guides and technical documentation • review build based on ee108ea

After the production workspaces migration, apply supabase/migrations/20261226000000_article_images.sql once in staging. It needs PostgreSQL 15 or newer, the existing (id, department) asset key, private bucket policies and article RLS. It adds an optional screenshot reference, a validation trigger and a partial index. No backfill or new bucket is needed. Test department access using actual staging roles. Verify approved image downloads and withdrawal before releasing shell v10. To roll back, restore the previous client with a fresh worker version. The nullable column can remain.

- Equipment Signal Flow Explorer uses the existing restricted signal records. An arrow requires an exact adjacent source and destination pair in both connection fields. A missing match leaves the connection unconfirmed. Confirm changes with the department lead. The display is documentation only. No physical devices or equipment APIs are involved.
- Sunday Operations keeps the timeline. Open a full station guide for the four sections. Current service headings determine phase changes. Review phases when renaming or translating tasks. Missing shutdown steps are left unspecified. The handover link opens the existing workflow.
- ATEM Storage Calculator uses user input only. Its allowance adds a percentage to estimated storage. Feed rates are assumed equal or averaged. Available space is optional. Capacity and write rate estimates do not establish hardware compatibility.
- Knowledge Base includes the existing troubleshooting entries. Open Reading mode for links to sections and printing. To add a screenshot, a scoped leader publishes an approved PNG, JPG or WebP through the asset library and selects it in the article editor. Expand the screenshot before printing. Withdrawing approval prevents new member downloads. Deleting the asset clears its reference.
- Department FAQs use visible articles, service guides and training objectives. They do not infer question frequency from member data.

Run node tests/operations.mjs for the isolated SQL suite (including tests/articles.sql), python tests/browser.py for mocked browser flows and node tests/invitations.mjs for invitation checks. Real file delivery, screen reader behavior and hard-copy output require staging checks. Never run fixture scripts against shared databases.

## Navigation cleanup • review build based on 87a2fbb

Client-only update. No schema, role, storage or data migration. Publish the HTML, workspace script, CSS and v11 service worker together after approval. Close old tabs to activate the worker. For rollback restore the preceding client with a new worker cache version.

- Sunday Operations contains the service-day summary and guides. Respond and check in under My schedule. Authorized leaders assign volunteers and record attendance under Roster & attendance. The old operationscenter link takes members to My schedule and leaders to the roster.
- My Dashboard shows personal work and summary cards. Leadership Center houses oversight, department requests, member management and administrator-only access controls. Announcements now live in Our Team. Leaders keep their existing department permissions.
- Creative Studio links projects and the asset library, including its Brand library section. Technical Resources includes equipment, signal flow, storage estimates and manuals. The old tech URL resolves to Resources.
- Help & Support groups troubleshooting, articles, FAQs and shared incidents. Local notes remain browser-only. The original incident and planner keys and URLs remain available. No entries are automatically shared.
- Media Academy owns the lesson lists. Department workspaces keep links to the applicable Academy teams and station guides. On phones use the Sections button below the page title.

Run python tests/browser.py for navigation, role and local storage checks. The test suite uses simulated sessions. Test actual account roles and old bookmarks before release.

## Retiring four website sections • review build based on 2e5e8a2

This update supersedes earlier navigation and publishing instructions. It removes both standalone library pages, Ministry Culture and the ATEM calculator from the client. Former links resolve to Home. Onboarding continues to Academy after the department request unless completing an invitation. Creative Studio opens projects directly, including for previous project bookmarks.

No migration or data purge is included. Existing records, storage policies and equipment documentation remain in place. Leaders can approve and attach a deliverable inside a project or a screenshot when editing an existing article. These files retain department-wide approved-file access under the existing storage rules. The client no longer lists all files. Archived records remain subject to existing backend access rules.

Test signed-in uploads in staging. The automated browser suite uses mocked storage. After release approval, publish the client files with worker cache v12. Close old tabs to pick up the update.
