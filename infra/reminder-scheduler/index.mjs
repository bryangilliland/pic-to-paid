// Photo-to-Paid reminder scheduler — runs daily from Amazon EventBridge Scheduler.
// A scheduled run has no signed-in user, so it calls the Amplify backend as service_role
// (SigV4-signed with the function's execution role; no secret key in code).
import { createClient } from '@aws-amplifygen3/backend-client-js'
import { fromNodeProviderChain } from '@aws-sdk/credential-providers'

const admin = createClient(process.env.AMPLIFY_BACKEND_URL, { awsCredentialsProvider: fromNodeProviderChain() })

export const handler = async () => {
  const nowIso = new Date().toISOString()
  const { data: due, error } = await admin
    .from('reminders')
    .select('id, invoice_id, stage, scheduled_for, invoices(status)')
    .eq('status', 'scheduled')
    .lte('scheduled_for', nowIso)
  if (error) throw new Error(`${error.code}: ${error.message}`)

  let sent = 0, canceled = 0
  for (const r of due ?? []) {
    const paid = r.invoices?.status === 'paid'
    // Delivery: reminders are logged in-app with a full email preview. To send real email,
    // add an SES call here (verified sender) and set channel = 'email'.
    const patch = paid ? { status: 'canceled' } : { status: 'sent', sent_at: nowIso }
    const { error: e } = await admin.from('reminders').update(patch).eq('id', r.id).eq('status', 'scheduled')
    if (e) { console.error(JSON.stringify({ reminder: r.id, error: e.message })); continue }
    paid ? canceled++ : sent++
  }
  console.log(JSON.stringify({ checked: due?.length ?? 0, sent, canceled }))
  return { checked: due?.length ?? 0, sent, canceled }
}
