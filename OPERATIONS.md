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
