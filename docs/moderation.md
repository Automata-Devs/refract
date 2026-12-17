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
