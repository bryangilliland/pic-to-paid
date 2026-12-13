# Pic-to-Paid

**From a photo to invoice in no time.** Pic-to-Paid is built for skilled trades and owner-operators: plumbers, electricians, carpenters, HVAC techs, painters, handymen, fabricators, landscapers, auto/body shops. You focus on your craft; Pic-to-Paid handles quoting, job tracking, invoicing, follow-ups and cash flow.

1. **Pic-to-Quote.** The customer scans the shop's QR code, snaps a photo, adds a note and gets an honest ballpark range. Amazon Bedrock vision *sizes* the job (hours + raw materials), and **the shop's own rate card prices it**, so the AI never invents a price.
2. **Accept & Track.** Leads → Quoted → In Progress → Complete → Paid. Accept a lead into a job, run a start/stop timer or log hours, add materials, and watch **live profit and margin** (`Quote − Labor cost − Materials`).
3. **Automated follow-ups.** Marking a job complete creates the invoice and schedules **3 / 7 / 14-day** payment reminders written from the shop's own editable templates. An EventBridge-scheduled Lambda sends whatever is due; recording a payment cancels the rest and fires a **Paid thank-you**.
5. **Customer confirmation + live tracker.** Every request gets a confirmation email preview with a **QR code** to `/track/[token]`, a public, branded page showing Request Received → Quoted → In Progress → Complete → Paid.
6. **Receipt scan with OCR.** On any job, snap a receipt: Amazon Bedrock Nova Lite vision extracts vendor, date, total and line items (on-device tesseract.js OCR is the fallback). The cost lands in Materials & Costs with the receipt image, and profit updates live.
7. **Shop branding.** Logo, accent color and tagline applied to the customer page, tracker and emails.
4. **Live Cash View.** Cash collected, unpaid receivables by aging bucket (0–30 / 31–60 / 60+), hours worked and real net margin across all jobs.

Built for the AWS **Amplify Your Ideas** hackathon (category `#commercial-potential`) by [CodeyWorks](https://codeyworks.com), Fort Worth, TX.

> **Judges:** open the live URL and click **1-click Demo Login**. You land in a seeded shop, *Stockyards Trade & Repair, Fort Worth, TX*. Open **Shop & QR → Open customer page**, submit a sample photo, and the lead appears on your Job Board. On **Invoices**, the **Demo Clock (+3d / +7d / +14d)** fast-forwards the reminder cadence.

## Architecture

```
Customer phone ──► /s/[slug]  (Next.js page, public)
                     │  photo → /api/upload  → presigned PUT → Amazon S3 (private bucket)
                     │  note+photo → /api/estimate → Amazon Bedrock (Converse, vision) ─┐
                     │                                  └─ fallback: shop rate card ◄────┘
                     └─ submit → /api/leads (server, service_role) → Amplify backend
Owner browser ──► /dashboard /jobs /invoices /shop
                     └─ @aws-amplifygen3/backend-client-js → Data API (PostgREST) + Better Auth
                                                            → managed Postgres, RLS per owner
EventBridge Scheduler (daily) ──► Lambda infra/reminder-scheduler → backend (service_role) → reminders
```

| Piece | Where |
|---|---|
| Amplify Gen 3 app config | `amplify.jsonc` (Next.js adapter build, `backend` block on) |
| Schema + RLS | `migrations/20261213040000_pic_to_paid_schema.sql`: `shops, leads, jobs, time_entries, materials, invoices, payments, reminders, files`. Each table has an owner column, RLS and owner-only policies |
| Browser data layer | `lib/store.tsx` (one store, two adapters: `demo` = localStorage, `cloud` = `lib/cloud.ts` Data API) |
| Estimate | `app/api/estimate/route.ts`, `lib/server/bedrock.ts`, `lib/estimator.ts` |
| Photos | `app/api/upload` (presigned PUT), `app/api/photo-url` (signed GET only if RLS shows the owner a lead/job using it) |
| Public lead intake | `app/api/leads`, `app/api/shops/[slug]` (service_role, server only) |
| Reminder scheduler | `infra/reminder-scheduler/` (Lambda + SAM `ScheduleV2`); the same rules run in-browser for the demo (`lib/reminders.ts`) |

**Security notes:** the publishable key is the only backend value in the browser. Service-role clients live only in server routes. Every table has RLS with `(select auth.uid()) = owner_id`. Public routes are rate limited. Shop rates for cloud estimates are read from the database, not trusted from the browser.

## Run locally (demo mode, no AWS needed)

```bash
npm ci
npm run build && npm start      # http://localhost:3000
# or: npm run dev
```

Without Amplify/AWS env vars the app runs in **demo mode**: data lives in the browser (seeded Fort Worth shop), and estimates use the shop rate card. `/api/health` shows which integrations are live.

End-to-end check (all 4 flows, console errors and horizontal overflow at 1440px and 390px):

```bash
PLAYWRIGHT_CORE=/path/to/playwright-core BASE=http://localhost:3000 node scripts/e2e-check.mjs
```

## Deploy on AWS Amplify (Gen 3, free Basic plan)

Prerequisites: AWS CLI v2 (2.35+, includes `aws amplifygen3`), Node 24+, an AWS account with Amplify permissions.

```bash
aws sso login            # or: aws login
aws amplifygen3 app list # verify credentials

# 1. Create the app + backend and apply migrations (first CLI deploy creates the backend)
aws amplifygen3 create --name pic-to-paid
aws amplifygen3 deploy                      # → preview URL from the "Visit:" line

# 2. Photos: an S3 bucket + integration (exposes BUCKET_NAME / BUCKET_REGION to server code)
aws s3api create-bucket --bucket <unique-bucket> --region <region> --create-bucket-configuration LocationConstraint=<region>
aws amplifygen3 integration connect s3 --name p2p-photos --id <unique-bucket> --env preview --env production

# 3. Bedrock vision (pin one model; call it once in the Bedrock console first)
aws amplifygen3 integration connect bedrock --name p2p-vision \
  --arn arn:aws:bedrock:us-east-1:<account>:inference-profile/us.amazon.nova-lite-v1:0 --env preview --env production

aws amplifygen3 deploy                      # integrations take effect on the next deploy
aws amplifygen3 deploy --env production     # only after the preview is checked

# 4. Reminder scheduler (EventBridge Scheduler → Lambda), once per environment
cd infra/reminder-scheduler && npm i
sam deploy --guided --parameter-overrides BackendUrl=$(aws amplifygen3 backend info -e production --output json --query BackendUrl --output text)
```

Basic-plan notes: backends sleep after 5 minutes idle (wake in seconds) and **pause after 7 days of inactivity** (`aws amplifygen3 backend resume`), so keep the app warm during judging. Bedrock is billed per token (pennies per estimate with Nova Lite) and runs on new-account credits.

## Hackathon proof: AWS Agent Toolkit + Amplify skill

`docs/agent-toolkit-proof/` holds the install log (`aws agent-toolkit add-skill --skill-name aws-amplify`, `list-installed-skills`, `aws amplifygen3 local init --type fullstack`) and a rendered terminal screenshot. The skill's conventions (`amplify.jsonc`, migrations with grants + RLS + policies, the backend client SDK, S3/Bedrock integrations, and the scheduled-Lambda pattern) shaped this codebase.

## License

[MIT](LICENSE) © 2026 Bryan Gilliland / CodeyWorks
