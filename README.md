# Pic-to-Paid

### 🔗 Live app: **[https://pic-to-paid.amplify.app](https://pic-to-paid.amplify.app)**: click **1-click Demo Login**, no account needed.

**From a photo to invoice in no time.** Pic-to-Paid is built for skilled trades and owner-operators: plumbers, electricians, carpenters, HVAC techs, painters, handymen, fabricators, landscapers and auto/body shops. You focus on your craft. Pic-to-Paid handles quoting, job tracking, invoicing, follow-ups and cash flow.

Built on **AWS Amplify Gen 3** for the AWS *Amplify Your Ideas* hackathon (`#commercial-potential`) by [CodeyWorks](https://codeyworks.com), Fort Worth, TX.

![Landing page](docs/screenshots/v2-landing.png)

## Features

| | |
|---|---|
| **Photo-to-quote** | The customer scans the shop's QR code, snaps a photo of the crack, leak or tear, adds a note and gets a ballpark in seconds. Amazon Bedrock (Nova Lite vision) *sizes* the job (hours + raw materials) and **the shop's own rate card prices it**, so the AI never invents a price. |
| **Confirmation email + live tracking QR** | Every request gets a confirmation email preview with a QR code to `/track/[token]`: a public, branded page showing **Request Received → Quoted → In Progress → Complete → Paid**, the photo, quote and invoice. |
| **Accept & track jobs** | One tap turns a lead into a job (**Accept Job**). Start/stop timer, hours and materials keep **live profit and margin** up to date. |
| **Receipt capture + OCR** | On any job, snap or upload a receipt (or click **Try Sample Receipt**). Bedrock vision extracts vendor, date, total and line items. If Bedrock isn't available, on-device OCR (self-hosted tesseract.js) takes over. The cost lands in Materials & Costs with the receipt image attached. |
| **Shop branding** | Logo, accent color and tagline appear on the customer page, tracker, emails and invoices. |
| **Custom follow-ups + paid thank-you** | Marking a job complete issues the invoice and schedules **3 / 7 / 14-day** reminders written from the shop's own editable templates (`{{customer_name}}`, `{{amount}}`, `{{tracking_url}}`, …). Recording a payment cancels the rest and sends a **Paid thank-you**. |
| **Branded PDF invoices** | **View Invoice** (job page, invoices list and the customer's tracker) builds a print-ready, letter-size PDF in the browser with the shop's colors, logo and contact details, line items, balance due or *Paid in Full*, and a tracking QR code. Open it in a new tab or download it. |
| **Live Cash View** | Cash collected, receivables by aging bucket (0–30 / 31–60 / 60+), hours worked and real net margin. |
| **Intake sorting** | Customer-page and owner-entered requests are tagged new job, reschedule, complaint, or spam. Spam is set aside. |
| **Parts list** | Drafts materials for a quote from the shop rate card, past materials, and receipts. Missing prices stay unpriced. |
| **Schedule** | Jobs get a date and time. Overlaps are flagged. Day-before reminders stay drafts until the owner approves them. |
| **Payment link + review ask** | Invoices show a shop-entered pay link (or a placeholder). After payment, a review ask waits for approval. |
| **Checker + morning brief** | Flags rate-card mismatches, double bookings, and unpaid invoices. The brief shows today's jobs, money in, and new leads. |
| **Approval gates** | Quote, invoice, review ask, and day-before reminder wait for the owner. Nothing is emailed automatically. |

| Customer request → confirmation + QR | Live tracker | Receipt OCR on a job |
|---|---|---|
| ![Confirmation](docs/screenshots/v2-confirmation-email-qr.png) | ![Tracker](docs/screenshots/v2-cloud-track-paid.png) | ![Receipt](docs/screenshots/v2-cloud-job-receipt.png) |

| Branding & templates | Paid thank-you | Branded PDF invoice |
|---|---|---|
| ![Shop](docs/screenshots/v2-shop-branding-templates.png) | ![Thank-you](docs/screenshots/v2-paid-thank-you.png) | ![Invoice PDF](docs/screenshots/v3-invoice-pdf.png) |

> **Judges:** open the live URL → **1-click Demo Login** → you're in *Stockyards Trade & Repair, Fort Worth, TX*. Try **Shop & QR → Open customer page**, send a sample photo, then follow the QR to the tracker. On a job, click **Try Sample Receipt**. On **Invoices**, use the **Demo Clock (+3d / +7d / +14d)**, **Record Payment** and **View Invoice**. **Owner sign-in → Create shop** runs everything against the real AWS backend.

## AWS architecture

```
Customer phone ──► /s/[slug] (public)
                     │ photo → /api/upload → presigned PUT → Amazon S3 (private bucket, Block Public Access)
                     │ note+photo → /api/estimate → Amazon Bedrock Nova Lite (Converse, vision) ─┐
                     │                                   └─ fallback: shop rate card ◄─────────┘
                     └ submit → /api/leads (server, service_role) → lead + confirmation email log
Customer QR ──► /track/[token] → /api/track/[token] (server, service_role, one row by unguessable token)
Owner browser ──► /dashboard /jobs /invoices /shop
                     ├ @aws-amplifygen3/backend-client-js → Better Auth + Data API (PostgREST) → Postgres (RLS per owner)
                     ├ receipts → /api/receipt-ocr (Bedrock vision) ─ fallback: tesseract.js in the browser
                     └ invoice PDF → jsPDF in the browser (logo via signed S3 URL, monogram fallback)
EventBridge Scheduler (daily) ──► Lambda infra/reminder-scheduler → backend (service_role) → reminders
```

- **Amplify Gen 3:** hosting (Next.js adapter), managed **Postgres**, **Better Auth** email sign-in and the **Data API**, configured in `amplify.jsonc`.
- **Schema + RLS:** `migrations/20261213040000_pic_to_paid_schema.sql` and `migrations/20261213153000_branding_tracking_receipts.sql`. Every table has an owner column, RLS, owner-only policies and grants. Anonymous clients get `42501` on every table, and public pages go through rate-limited server routes.
- **Amazon S3** (`p2p-photos` integration): presigned PUT/GET for customer photos, logos and receipts. Owner uploads are scoped to the shop, and signed views are issued only if RLS shows the owner a row that uses the object.
- **Amazon Bedrock** (`p2p-vision`, `us.amazon.nova-lite-v1:0`): job sizing and receipt extraction, each with a graceful fallback (rate card / on-device OCR), so the app never breaks when Bedrock is throttled or unavailable.
- **Dual-mode data layer:** `lib/store.tsx` runs the same UI on localStorage (demo) or the Data API (cloud), with cloud writes serialized in order.

## AWS Agent Toolkit proof (`aws-amplify` skill)

[`docs/agent-toolkit-proof/`](docs/agent-toolkit-proof/) proves the **AWS Agent Toolkit** `aws-amplify` skill was installed and used:

- [`install-log.txt`](docs/agent-toolkit-proof/install-log.txt): `aws agent-toolkit add-skill --skill-name aws-amplify` and `list-installed-skills` output
- [`skill-install-proof.png`](docs/agent-toolkit-proof/skill-install-proof.png): terminal screenshot
- [`installed-SKILL-header.md`](docs/agent-toolkit-proof/installed-SKILL-header.md), [`aws-skill-metadata.txt`](docs/agent-toolkit-proof/aws-skill-metadata.txt): the installed skill
- [`amplify-deploy-log.txt`](docs/agent-toolkit-proof/amplify-deploy-log.txt): redacted preview and production deploys, integrations, RLS checks and live Playwright results

The skill's rules shaped the build: `amplify.jsonc`, migrations with grants + RLS + policies (never edited once applied), the publishable key in the browser and `service_role` only on the server, typed S3/Bedrock integrations, and production deployed only after a checked preview.

## Run locally (demo mode, no AWS needed)

```bash
npm ci
npm run dev                      # http://localhost:3000
# or: npm run build && npm start
```

Without Amplify env vars the app runs in **demo mode**: data lives in the browser (a seeded Fort Worth shop), estimates use the rate card and receipts use on-device OCR. `/api/health` shows which integrations are live.

Live smoke tests (Playwright, demo + cloud):

```bash
BASE=https://pic-to-paid.amplify.app PLAYWRIGHT_CORE=/path/to/playwright-core node scripts/live-check-v2.mjs all
BASE=https://pic-to-paid.amplify.app PLAYWRIGHT_CORE=/path/to/playwright-core node scripts/live-check-v3.mjs all
```

## Deploy on AWS Amplify Gen 3 (free Basic plan)

Prerequisites: AWS CLI v2 with `aws amplifygen3`, Node 24+, an AWS account. Use a region where Amplify Gen 3 is available (this project runs in `us-east-2`).

```bash
aws amplifygen3 app list                     # verify credentials
aws amplifygen3 create --name pic-to-paid
aws amplifygen3 deploy                       # preview: applies migrations/, prints the URL

# Photos: private S3 bucket + CORS (PUT/GET from your Amplify origins), then the integration
aws s3api create-bucket --bucket <bucket> --region us-east-2 --create-bucket-configuration LocationConstraint=us-east-2
aws s3api put-public-access-block --bucket <bucket> --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-cors --bucket <bucket> --cors-configuration file://cors.json
aws amplifygen3 integration connect s3 --name p2p-photos --id <bucket> --env preview
aws amplifygen3 integration connect s3 --name p2p-photos --id <bucket> --env production

# Bedrock vision (Nova Lite inference profile)
aws amplifygen3 integration connect bedrock --name p2p-vision \
  --arn arn:aws:bedrock:us-east-2:<account-id>:inference-profile/us.amazon.nova-lite-v1:0 --env preview
aws amplifygen3 integration connect bedrock --name p2p-vision \
  --arn arn:aws:bedrock:us-east-2:<account-id>:inference-profile/us.amazon.nova-lite-v1:0 --env production

aws amplifygen3 deploy                       # check the preview first
aws amplifygen3 deploy --env production      # then production

# Optional: EventBridge Scheduler → Lambda reminder sender
cd infra/reminder-scheduler && npm i && sam deploy --guided
```

Basic-plan notes: backends sleep after 5 minutes idle (they wake in seconds) and **pause after 7 days of inactivity** (`aws amplifygen3 backend resume --env production`).

## License

[MIT](LICENSE) © 2026 Bryan Gilliland / CodeyWorks
