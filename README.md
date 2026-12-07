> Monorepo: the CRM lives in `apps/web`, and the standalone quotation generator lives in `apps/quotations`; shared packages belong in `packages/`. Run Bun commands from the repository root and place environment variables in `apps/web/.env.local`.

## Quotation generator

[Quotient](apps/quotations/README.md) creates architecture, renovation, and building quotations for homeowners and companies, with project sites, work sections, construction units, scope, exclusions, payment milestones, PDF download, and browser-local drafts with JSON backup/restore. It runs independently of the CRM and needs no environment variables or database.

```bash
bun install
bun run dev:quotations
```

Open http://localhost:3001. `bun run dev` runs both apps; `bun run start:quotations` starts the production quotation app after building. Drafts stay in the browser, and sending/acceptance statuses are managed manually.

# Studio CRM

Landing-page enquiries can create CRM clients through the authenticated
[enquiry integration](docs/landing-enquiry-integration.md). The guide includes
deployment steps, the API contract, and a prompt for the landing-site project.

A client and project workspace for architecture firms, built with Next.js 16, Neon Postgres, and Drizzle ORM.

- Clients: individual homeowners or organizations, client types, relationship status, lead architects, search, filters, and CSV export.
- Contacts: client representatives, homeowners, consultants, and other project contacts, with email, phone, and role.
- Projects: Briefing, Concept design, Detailed design, Approvals, Construction, Handover, On hold, and Cancelled phases. Each project has a site address, brief, architectural fee in INR, progress, lead architect, and target handover date.
- Tasks: client-linked drawing reviews, site visits, decisions, due dates, overdue indicators, and completion.
- Project workspace: open a project from the Projects board or a client record to manage its brief, tasks, correspondence (including meetings), contacts/consultants, document links, and quotations. Assign existing client-only records from the workspace or choose a project in their editor. Existing records remain client-only after upgrading. Files are HTTP(S) links to your storage provider; uploads are not included.
- Approvals and design changes: each project has registers for design approvals, stage sign-offs, and scope changes. Track the decision-maker, deadline, phase, submitted revision, status, approved revision, decision date, and supporting notes. Changes carry an additional architectural fee in INR and schedule impact in days (positive for delay, negative for earlier delivery). Pending overdue items are highlighted; approved changes show their recorded extra fees. Decisions are manually recorded by studio members, rather than sent to clients for signature. Impacts do not automatically change project fees, handover dates, or phases.
- Fee milestones and payments: the project Fees section schedules architectural fees in INR by phase and due date, links accepted project quotations, and records an invoice number/date per milestone. Track partial receipts, payment methods, transaction references, overdue invoices, and balances. Receipt voids retain the reason and restore the balance; duplicate invoice/receipt numbers and overpayments are rejected. Amounts are tracked separately from the project's agreed fee and construction budget.
- Project schedules and deliverables: each project has a Schedule section with planned/actual start and finish dates and an active studio teammate responsible for each delivery phase. Use reusable Residential, Interiors, Renovation, or Commercial starters (12 items across six phases), then edit, assign, date, complete, and add project-specific deliverables. Reapplying a starter adds missing items while preserving existing work.
- Project deletion removes its file links, approvals, design changes, fee milestones, receipts, phase schedules, and deliverables and returns its tasks, contacts, and correspondence to the client. Project clients are fixed after creation to preserve record ownership.
- Correspondence: notes, calls, emails, and meetings in each client's history.
- Studio overview: client and active project counts, active project fees, phase counts, target handovers, and outstanding tasks. Active totals include on-hold projects; handover and cancelled projects are excluded. Client progress is weighted by active project fees, with a simple average when all fees are zero.
- Custom email-code sign-in powered by WorkOS, with individual accounts, organization membership, and server-enforced roles.
- Admin console: invite teammates, change roles, suspend/restore access, and revoke pending invitations.

## Client portal

Apply migration `0010_client_portal` with `bun run db:migrate`. Add a WorkOS organization role with the exact slug `client` and keep the existing default role. Give portal accounts only the `client` role.

1. In **Users and access**, invite the client with the **client** role. They accept the invitation and sign in with their email code.
2. Open **Manage client portal access** and link the verified email to the matching CRM client record. Each account can be linked to one record, and each record can have several accounts. Revoke a link from the same page.
3. In a project's approval or design change editor, select **Share in client portal**. Previously recorded requests start private. Clients see the request scope, revision, deadline, outcome, and design change impacts. Studio decision notes stay internal.

Clients sign in at `/portal` and can view progress, target handover dates, and issued invoice references with amounts and payment status. The studio can open the same view from **Client portal** in the CRM or **View client portal and comments** on a shared request. Studio admins and members can reply to comments. The portal records decisions with the verified account and server date. To request a different revision after a portal decision, create a new approval request.

## Project schedules and deliverables upgrade

Run `bun run db:migrate` before starting the updated CRM. Migration `0008_soft_titania` adds phase schedules and project deliverables with indexed project/client references, one schedule per project/phase, date-order checks, and starter-item uniqueness. Existing projects display all six delivery phases with unset dates until recorded. On hold and Cancelled remain project statuses rather than scheduled delivery phases.

Open a project → **Schedule**. Record planned and actual start/finish dates and the responsible teammate for each phase; unknown dates may stay empty. Actual finish requires an actual start on or before it. An unfinished phase is overdue after its planned finish date. Completed phases show the calendar-day difference from their planned finish. These dates do not change the project's current phase, progress, fees, or handover date.

Apply a Residential, Interiors, Renovation, or Commercial starter to add 12 editable deliverables, two per delivery phase. Choose an optional default teammate. Application creates missing phase rows and starter items in one database statement; repeat/concurrent applications preserve existing dates, leads, custom item edits, assignments, and completion. Deleting a starter item and reapplying adds that missing item again. Custom deliverables are preserved. Starter checklists are a starting point to adapt to the project's scope, not a determination of required approvals or deliverables. Keep existing starter keys/order stable when maintaining the built-in lists.

Phase leads and deliverable owners are independent assignments to active WorkOS admins/members in the configured studio. New deliverables default to the selected phase's current lead and follow phase changes until a teammate or Unassigned is explicitly selected. Editing an existing deliverable preserves its current assignment when its phase changes. `GET /api/crm/team` exposes only assignable teammate IDs, names, and emails to users with CRM read access. Assignment names are stored with records so existing assignments remain readable when teammates leave; unchanged assignments can still be updated during a directory outage. New/reassigned owners are checked against the current directory. Viewers can read schedules and checklists, while members/admins can edit them.

Deliverables have optional due dates, notes, and server-recorded completion timestamps. Reopening clears the completion timestamp; ordinary edits preserve it. Filters show Open, Completed, or All items by phase. Partial updates preserve omitted dates and assignments. Schedule and deliverable PATCH requests must include the `rowVersion` from the snapshot used to open the editor (or render a completion checkbox). Treat this value as an opaque string. Missing or malformed versions return 400; stale versions or concurrent updates return 409 and keep the newer record unchanged. Refresh the workspace and reopen a conflicted editor to review the latest values. Successful creates/updates also return the new `rowVersion`. Deleting a phase schedule removes its dates/lead but keeps its deliverables. Project/client deletion removes both schedules and deliverables.

## Fee milestones and payments upgrade

Run `bun run db:migrate` before starting the updated CRM. Migration `0007_heavy_hobgoblin` adds fee milestones and payment receipts. Database triggers atomically maintain each milestone's received amount and reject overpayments, including concurrent writes, or reductions below receipts. The migration also prevents deleting individual milestones with receipt history; project/client deletions still remove their related billing records.

Each milestone can reference one accepted INR quotation for the same project and one invoice (invoice numbers are unique across the studio). Record the full amount to collect for that milestone; this tracker stores invoice references and does not generate invoice documents or calculate tax. Receipt numbers are unique within a project, including voided receipts, so retries cannot record the same receipt twice. Receipt corrections can update the amount or mark it Voided with a reason; receipts cannot be deleted through the API. Invoice and receipt dates are calendar dates. Overdue means an issued invoice has an unpaid balance and a due date before today in the user's local calendar; planned milestones without invoices are not counted as overdue invoices.

Scheduled, invoiced, received, outstanding, and overdue figures are calculated from the ledger with exact paise arithmetic. Outstanding includes all scheduled fees less recorded receipts; voided receipts do not count. A difference between scheduled fees and the project fee is shown for review. Adding or linking milestones does not change quotation amounts, project fees, construction budgets, handover dates, or approved change impacts. An existing quotation link is retained if the source later changes status; new links require an accepted INR project quotation. Members/admins manage billing records; viewers can read them.

## Approvals and design changes upgrade

Run `bun run db:migrate` before starting the updated CRM. Migration `0006_redundant_slayback` creates project decision records, with indexed project/client references and constraints for approved revisions, decision dates, and change impacts. Existing records are unchanged. Members/admins manage decisions; viewers can read them. A decision remains attached to its original project. Approved decisions require an approved revision and a decision date; rejected or withdrawn decisions also require a date. To preserve earlier revision decisions, create a new entry when requesting approval of a later revision.

## Project workspace upgrade

Run `bun run db:migrate` before starting the updated CRM. Migration `0005_shocking_felicia_hardy` adds optional project assignments, checks that linked projects belong to the same client, and creates project document links. It does not infer project assignments from old client records.

## Upgrade from the sales CRM

Run `bun run db:migrate` before starting this version. Migration `0001_architecture_projects` preserves client and project IDs, relationships, contacts, tasks, activity, owners, and monetary values. The internal `companies` and `deals` table names and API routes remain stable.

Existing sales stages move to Briefing, except Lost records, which move to Cancelled. Won sales require project delivery work and therefore also start in Briefing. Old stages, win probabilities, and expected close dates are recorded in each project's brief. Project progress resets to zero and target handover dates are cleared; review these and the imported monetary values before treating them as architectural fees. Existing sales categories are saved in the client description and removed from selectable tags so the firm can assign the correct client type and relationship status.

New projects have site address and brief fields. New clients start with no projects; create named projects from the client details or Projects view. The client creation form also supports optional initial project records.

## Run locally

Requires Bun, Node.js 20.19+ (used by the project scripts), and a Neon project.

**Upgrading an existing checkout:** Before running any Bun command, move the old root `.env.local` to `apps/web/.env.local`. If the destination already exists, reconcile the files manually first, keeping the intended database settings and the existing `WORKOS_COOKIE_PASSWORD`, then remove the root copy. Do not overwrite either file without checking it. Keeping the cookie password preserves existing sessions.

```bash
# If apps/web/.env.local does not already exist:
mv .env.local apps/web/.env.local
```

Bun can load a root `.env.local` and pass its values to the app, where they take precedence over the app's environment file. Ensure the root copy is gone before continuing.

```bash
bun install
bun run setup
```

Open `apps/web/.env.local`. Set `DATABASE_URL` to your Neon **primary read/write** connection string with `sslmode=require`. A read replica cannot run migrations or save CRM records. The database role must be allowed to create schemas, tables, indexes, and enum types.

`bun run setup` creates a private `.env.local` and generates `WORKOS_COOKIE_PASSWORD` and `LANDING_ENQUIRY_SECRET` without printing them. Existing secrets of at least 32 characters are preserved; missing or shorter values are replaced. Use the enquiry secret as `CRM_ENQUIRY_SECRET` on the landing server. Fill in the WorkOS values from `apps/web/.env.example` before signing in. No shared workspace password is accepted.

### Configure WorkOS

1. Create a WorkOS environment and copy its API key and client ID into `WORKOS_API_KEY` and `WORKOS_CLIENT_ID`.
2. Create one organization for this CRM and set `WORKOS_ORGANIZATION_ID` to its ID. The app deliberately uses **one shared CRM database and one allowed organization**, rather than exposing the same data to multiple organizations.
3. In WorkOS roles, create the exact slugs `admin`, `member`, and `viewer`. Set `viewer` as the default role; assign greater access explicitly. This application maps these slugs to the permissions below. Unknown roles receive no access.
4. Enable **Magic Auth** in WorkOS Authentication settings and keep WorkOS Magic Auth email delivery enabled. Sign-in happens inside the CRM: enter an email, then the six-digit code. Codes expire after 10 minutes. Set the application's **User invitation URL** to `http://localhost:3000/login` so invitation links use this form and pass their `invitation_token` to WorkOS. Keep `http://localhost:3000/callback` as an allowed redirect URI and set `NEXT_PUBLIC_WORKOS_REDIRECT_URI` to that URL. Set the default sign-out URI to `http://localhost:3000/login`. Use your deployment's HTTPS URLs in production.
5. Bootstrap the first administrator in the **WorkOS dashboard**: create/invite your account into the configured organization and assign its membership the `admin` role. Signing up alone does not grant CRM access. Do not configure automatic organization membership for untrusted domains.
6. Sign in and open **Users and access** in the CRM header (or `/admin`) to manage your team. WorkOS sends the invitations, which expire after seven days.

See the official [Magic Auth guide](https://workos.com/docs/authkit/magic-auth), [custom invitation URLs](https://workos.com/docs/authkit/custom-emails), [AuthKit Next.js setup](https://workos.com/docs/sdks/authkit-nextjs) and [organization membership API](https://workos.com/docs/reference/authkit/organization-membership).

| Role   | CRM records                        | Users and access                                          |
| ------ | ---------------------------------- | --------------------------------------------------------- |
| Admin  | Read, export, create, edit, delete | Invite, assign roles, suspend/restore, revoke invitations |
| Member | Read, export, create, edit, delete | No access                                                 |
| Viewer | Read and export                    | No access                                                 |

### Passkeys and account security

Email-code login stays inside the CRM. The optional **Sign in with a passkey** button opens WorkOS's hosted AuthKit screen, then returns to the CRM through `/callback`. WorkOS currently supports passkey sign-in through its hosted screen, rather than a custom authentication API. New teammates first accept their invitation using the email-code flow. Once signed in, every role can open **Security** in the header (`/account/security`) to view, register, or remove their own passkeys.

Enable passkeys in the WorkOS dashboard. Before production enrollment, configure a stable AuthKit custom domain: passkeys are bound to their registration domain. Add the CRM's exact origin to WorkOS's allowed web origins/CORS settings. Production registration requires HTTPS and a WebAuthn-capable browser/device. Keep the existing callback and sign-out URLs configured. The CRM origin must also be valid for the exact relying-party ID (`rp.id`) returned by WorkOS. A localhost page cannot register a credential for an unrelated WorkOS-hosted domain. Adding CORS origins alone does not grant WebAuthn permission, and configuring sibling custom domains does not automatically make the relying-party ID valid. In an incompatible setup, use WorkOS-hosted enrollment during sign-up/progressive enrollment, or obtain a supported relying-party/origin configuration from WorkOS before using the in-app registration flow. Existing-user enrollment options depend on the enabled WorkOS flow; the hosted UI is not a general passkey management page. Do not replace `rp.id` in the client: WorkOS verifies the original challenge, origin, and relying party.

The Security page uses WorkOS's [Widgets Authentication API](https://workos.com/docs/widgets-api/authentication) with the current authenticated user's session. It requires a separate email verification before adding or deleting a passkey; elevated access stays in memory and expires automatically. The API chooses the user from the server session, never a supplied user ID. Removing a passkey from the account does not delete the saved entry in the device's password manager. Email-code sign-in remains available for account recovery. See [WorkOS passkeys](https://workos.com/docs/authkit/passkeys).

The custom login supports email verification codes for existing workspace members and invited teammates. Unknown or suspended accounts receive the same code-request response without being sent a code. Only a verified WorkOS authentication response followed by an active, recognized organization membership creates a session. Codes and tokens never reach the client response or application logs. WorkOS enforces its authentication/email limits; the app also limits attempts per recipient and action in each server process, using bounded local storage. There is no shared local login budget that anonymous requests can exhaust for everyone; under heavy recipient churn, old local counters may be evicted while WorkOS continues to enforce provider-side limits. Organization policies requiring SSO or MFA remain enforced; the email-code form asks those users to contact their administrator rather than bypassing those policies; the optional hosted sign-in can handle the organization’s other enabled methods.

Open CRM, admin, and security pages also recheck access every five seconds while visible and whenever the tab regains focus. A denied or failed access check hides the workspace, clears cached CRM records and open detail/editor state, and blocks exports. CSV exports are generated on the server from fresh database records after a current membership check; they no longer use browser-cached rows. Late responses from requests started before revocation cannot repopulate the cleared store. This removes access from the running UI; data already downloaded or copied before revocation cannot be recalled.

Every CRM/admin request checks both the current WorkOS session status and current organization membership, so a role change or suspension applies on the next request even if an older session token still contains a previous role. Failed provider checks deny access. Administrators cannot change their own role or suspend themselves through the CRM; another administrator can make those changes. WorkOS remains the source of truth for identities, roles, and memberships; no user migration or additional CRM tables are needed.

```bash
bun run db:migrate
bun run dev
```

Open http://localhost:3000 and sign in with WorkOS. Create a company, then open its details to add contacts, deals, follow-ups, and activity. The database starts empty; the app does not silently import the old mock dataset.

Optional sample data (adds one clearly marked demo account, removable by deleting that company):

```bash
bun run db:seed --demo
```

## Database changes

`apps/web/lib/db/schema.ts` defines the schema. Checked-in SQL migrations and Drizzle metadata are in `apps/web/drizzle/`.

```bash
bun run db:generate  # after editing the schema; review generated SQL
bun run db:migrate   # apply pending migrations
bun run db:studio    # inspect the configured database locally
```

All related records have indexed company foreign keys and cascade on company deletion. Money uses Postgres `numeric(14,2)`. Company creation and any initial opportunities run in one transaction through Neon HTTP batch. Company totals come from open deals; Won and Lost deals are excluded. Win probability is weighted by deal value. Activity history supplies each company's last interaction and 14-day trend. CSV export reflects the active company filters.

## Checks

```bash
bun run test
bun run typecheck
bun run lint
bun run build
```

Tests apply the real Drizzle migrations to an isolated PGlite Postgres instance and cover foreign keys, money precision, constraints, cascade deletion, input validation, role permissions, admin authorization, organization isolation, invitations, self-lockout prevention, and pipeline summaries. They do not require a Neon connection.

To check a configured running app:

```bash
bun run start --port 3100
# In a separate terminal: unauthenticated API checks without a database:
bun run test:integration --auth-only
# Full CRM CRUD: provide a private file containing a valid WorkOS Cookie header
# from a member/admin browser session. Use a test environment; creates/cleans a test account.
TEST_COOKIE_FILE=/path/to/private-cookie-file bun run test:integration
```

Set `TEST_BASE_URL` to test a different URL. The runner never prints the cookie. Real WorkOS sign-in, invitation delivery, and session refresh require configured WorkOS credentials and a browser session; the automated unit tests use provider stubs.

## Deploy

Set `DATABASE_URL`, `WORKOS_API_KEY`, `WORKOS_CLIENT_ID`, `WORKOS_ORGANIZATION_ID`, `WORKOS_COOKIE_PASSWORD`, `NEXT_PUBLIC_WORKOS_REDIRECT_URI`, and `NEXT_PUBLIC_SITE_URL` in your deployment environment. Set the public redirect URI before building, because Next.js embeds `NEXT_PUBLIC_*` variables at build time. Apply existing database migrations before starting the release. Run `bun run build` and `bun run start`, or deploy to your Next.js hosting provider. Production requires HTTPS. Keep the API key and cookie password private; rotating the cookie password invalidates existing sessions.

Owners on CRM records remain editable sales labels, separate from login accounts. All allowed organization members share the same records according to their role. CRM email sequences are not implemented; WorkOS handles authentication and invitation email.
