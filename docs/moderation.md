# Moderation and legal

## Reports (DSA art. 16)

Every public page has a **Report** link in its footer (`/contact?profile=<slug>`). The `/contact` form also takes general messages, privacy requests and appeals.

- Reports are stored in `report`. Each IP can file 5 per day, counted in the CACHE KV under a salted hash, so no raw IP is stored.
- The reporter's email is optional. A report that names a page needs a good-faith statement.

## Deciding (DSA art. 17)

`/admin` is for users with `role = 'admin'`; everyone else gets a 404. To grant the role, run this in the Neon SQL editor on the `main` branch:

```sql
update "user" set role = 'admin' where username = '<your username>';
```

For each report the admin picks an action and writes a statement of reasons:

| Action          | Effect                                                                                       |
| --------------- | -------------------------------------------------------------------------------------------- |
| Dismiss         | Nothing changes                                                                              |
| Disable link    | `block.safety = 'flagged'`: hidden from the page, `/go` returns 410, the owner can't edit it |
| Hide page       | `profile.suspended_at` is set and the page returns 404                                       |
| Suspend account | Hides the page, bans the user and signs them out everywhere                                  |

- Every decision goes into `audit_log`.
- The owner sees the statement in a banner on their dashboard, with a reference number and an appeal link (`/contact?reason=other&ref=…`).
- A hidden page can be restored from the **Handled** tab.

## Admin console

The console lives at `/admin`. The **Admin** link in the dashboard header appears only for admins.

| Section   | What it's for                                                                                     |
| --------- | ------------------------------------------------------------------------------------------------- |
| Overview  | Open reports, disabled links, suspensions, totals and 30-day signup and view charts               |
| Reports   | The report queue (above)                                                                          |
| Users     | Search by username, name, email or ID. Filters: new, unverified, suspended, admins                |
| User page | Account, sign-in methods, sessions, pages, badges, reports, activity, staff notes and all actions |
| Pages     | Every page, with live, draft and hidden filters plus the most-viewed                              |
| Links     | Every outbound link. Search a domain (e.g. `bit.ly`) to find and disable all links to it          |
| Media     | Recent uploads, with removal                                                                      |
| Audit log | Everything recorded in `audit_log`, filterable by kind and by who did it                          |

Actions on a user page:

| Action                    | Notes                                                                                                                   |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Verify email              | Marks the address as verified                                                                                           |
| Sign out everywhere       | Deletes all sessions                                                                                                    |
| Make admin / remove admin | Making someone an admin needs their username typed to confirm. Removing the role signs them out                         |
| Suspend / lift            | A reason is required. Suspending bans the user, signs them out and hides their pages                                    |
| Hide / restore page       | Per page, with a reason                                                                                                 |
| Delete account            | Permanent. Needs the username or email typed to confirm. Removes uploads too, and the audit log keeps the username only |
| Staff note                | Internal only, never shown to the user                                                                                  |

**Safeguards**

- Admins can't act on their own account or on another admin. Remove the other admin's role first.
- Every action needs a reason of at least 10 characters. The reason is stored in `audit_log`.

**Statements of reasons**

- Actions taken without a report create an already-handled report "Opened by Refract staff." This means the owner gets a DSA statement of reasons with an appeal link, as for reported content.
- Removing an upload shows the owner a "file removed" notice for 30 days.

**Email**

- Users are not emailed about any of these actions yet, because sending needs a Resend key and a verified domain.
- A suspended user can't sign in to see the statement. Appeals go through `/contact`.

## Retention

`purgeExpired` (`src/server/analytics.ts`) deletes the following:

- expired sessions and verification tokens;
- rate-limit rows older than 1 day;
- analytics older than the owner's plan shows;
- handled reports and audit-log rows older than 12 months.

The privacy policy states these same periods, so keep the two in step.

## Your data (GDPR art. 15/20)

**Settings → Your data** downloads `/dashboard/settings/export`, a JSON copy of the account. It contains no tokens or password hashes, and analytics are aggregated per day.

## Legal pages

`/terms`, `/privacy` and `/cookies` read the operator, contact address, governing law and supervisory authority from `src/config/legal.ts`.

- The pages show `contactEmail` next to the contact form; set it to `null` to show only the form.
- When the text changes, update `lastUpdated`. The terms promise 30 days' notice for material changes.

## The Discord server bot

The bot moderates the Refract Discord server separately from the website: a ban there doesn't touch
the Refract account, and the other way round. It runs in the `DiscordGateway` Durable Object
(`worker/bot/`), keeps its data in that object's SQLite, and is set up in **Admin → Discord bot**.

- **Cases.** Every action gets a number and a post in the mod log. `/case view` looks one up,
  `/case reason` corrects it, in the mod log too.
- **Temporary bans.** `/ban duration:3d`. The bot lifts them itself, checking every 30 seconds, and
  tries again 10 minutes later if Discord refuses. A permanent ban or `/unban` cancels the timer.
- **Warning steps.** Up to five, such as a timeout at 3 and a ban at 5. The highest step reached
  applies to each new warning. Warnings can stop counting after a number of days; they stay in the
  history.
- **Reports.** Members right-click a message, then **Apps → Report to staff**. It goes to the report
  channel (or the mod log) with buttons to act on it. The buttons check the same permissions and
  role order as the commands. The reported person isn't told who reported them.
- **Roles.** The role menu and the roles given on joining never hand out a role that can moderate or
  manage the server (`isStaffRole`), even if it gained those permissions after it was picked.
