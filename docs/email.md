# Email delivery

Refract sends two kinds of email today: **verify your email** and **reset your password**.
Which service sends them depends on what is configured:

| Configured         | Sender                                  | Notes                                   |
| ------------------ | --------------------------------------- | --------------------------------------- |
| `RESEND_API_KEY`   | Resend, our own templates, `EMAIL_FROM` | The long-term setup. Needs a domain.    |
| `FIREBASE_API_KEY` | Firebase Authentication (interim)       | No domain needed. Firebase's templates. |
| neither            | Written to `.outbox/` (dev and tests)   | Production refuses to start sending.    |

## Firebase as an interim carrier

Firebase Authentication can email verification and password-reset links from
`noreply@<project>.firebaseapp.com`. We use it only as a carrier: Better Auth remains the
source of truth.

1. For each address Firebase needs a user of its own, so `server/firebase-mailer.ts` creates a
   _mirror user_ with a password derived from `BETTER_AUTH_SECRET` (never shown or used
   anywhere else). It is deleted together with the Refract account.
2. We ask Firebase to send its email with **our** signed verify/reset URL as the `continueUrl`.
3. The link in the email opens `/auth/email-link`, which forwards to that `continueUrl` only if
   it is one of our own verify or reset endpoints. Firebase's one-time code is ignored.

Rotating `BETTER_AUTH_SECRET` changes the derived passwords; existing mirror users then can't be
used. Delete them in the Firebase console (Authentication → Users) if that happens.

### Setup (one time)

1. Create a project at console.firebase.google.com (the free Spark plan is enough).
2. **Authentication → Get started → Sign-in method:** enable **Email/Password**.
3. **Authentication → Settings → Authorized domains:** add the app's domain
   (`refract.owengjaltema2.workers.dev` for now).
4. **Authentication → Templates:** for both **Email address verification** and **Password reset**,
   open the pencil icon:
   - set the sender name to `Refract`, and adjust the subject and text if you like;
   - choose **Customize action URL** and enter `https://<app domain>/auth/email-link`.
     This is required: without it, Firebase's own page would handle password resets.
5. **Project settings → General → Web API key:** copy it. In the Cloudflare dashboard open
   Workers → `refract` → Settings → Variables and secrets, and add `FIREBASE_API_KEY` as a
   **Secret**.
6. Optional hardening: in Google Cloud console → APIs & Services → Credentials, restrict the key
   to the **Identity Toolkit API**.

### Caveats

- Mail from `firebaseapp.com` lands in spam more often than mail from our own domain.
- Firebase limits how many of these emails a project can send per day.
- Google processes the email address to deliver the message; the privacy policy must name
  Firebase as a processor while it is in use.
- Other emails (moderation notices, receipts) need Resend and a domain.
