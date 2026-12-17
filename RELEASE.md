# Media Central rollout

Baseline 5985522. Production HTML matched main at inspection. Reuse the existing role helpers, memberships, Academy, training sync, approval RPCs, member administration, roster, incidents, announcements, equipment and Sunday guides.

1. Apply additive database migrations and restrict existing inventory reads. Keep operational routing content outside the public repository.
2. Integrate the protected workspaces and dashboard. Update the public shell and service worker separately.
3. Run rollback-only RLS fixtures and browser scenarios. Push a preview branch and compare served files. Review results before fast-forwarding main.
4. Verify production HTML, application scripts and worker. No existing account, assignment or training row should be rewritten by the migration.

## Rollback

In Vercel promote the previous production deployment for 5985522. Revert the release commits in reverse order on a new branch and review before merging. If the previous worker remains installed, publish a replacement worker with a new version so clients retire this shell. Leave the additive schema and restrictive policies in place. Keep Under Maintenance records until the older UI supports that status. Never restore the old unrestricted equipment read policy. For a data incident, restrict access first, export new rows and private objects, and restore a backup to an isolated project for comparison before any selective restore. Do not drop tables or buckets containing member data.
