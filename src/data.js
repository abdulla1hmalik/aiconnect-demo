// NexaFlow demo data. Prices/features below are illustrative demo data only —
// every tool output that surfaces them is labelled with `demoData: true`.

export const PLANS = [
  {
    id: 'launch',
    name: 'Launch',
    monthlyPriceUsd: 19,
    seatLimit: 5,
    seatLimitLabel: 'Up to 5 seats',
    features: [
      'Up to 5 seats',
      'Core automations',
      'Email support',
    ],
    support: 'Email support',
    bestFor: 'Small teams getting started with business automation.',
  },
  {
    id: 'growth',
    name: 'Growth',
    monthlyPriceUsd: 49,
    seatLimit: 25,
    seatLimitLabel: 'Up to 25 seats',
    features: [
      'Up to 25 seats',
      'Core automations',
      'Advanced automations',
      'Integrations',
      'Priority support',
    ],
    support: 'Priority support',
    bestFor: 'Growing teams that need integrations and advanced automations.',
  },
  {
    id: 'scale',
    name: 'Scale',
    monthlyPriceUsd: 99,
    seatLimit: null, // null = unlimited seats
    seatLimitLabel: 'Unlimited seats',
    features: [
      'Unlimited seats',
      'Core automations',
      'Advanced automations',
      'Integrations',
      'SSO (single sign-on)',
      'Audit log',
      'Dedicated support',
    ],
    support: 'Dedicated support',
    bestFor: 'Larger organisations that need SSO, an audit log, and dedicated support.',
  },
];

export const HELP_ARTICLES = [
  {
    id: 'reset-password',
    title: 'Reset your password',
    body: 'If you cannot sign in, use the "Forgot password" link on the NexaFlow sign-in page and we will email you a reset link. The link expires after 60 minutes and can be used once. If the email does not arrive, check your spam folder and confirm you entered the address you signed up with. Workspace admins cannot see or set another member\'s password, but they can remove and re-invite a member whose account is locked.',
    tags: ['password', 'login', 'sign in', 'reset', 'account', 'forgot'],
  },
  {
    id: 'billing-and-invoices',
    title: 'Billing, invoices, and receipts',
    body: 'Workspace owners and billing admins can view invoices under Settings > Billing. Each invoice shows the plan, billing period, and amount charged, and can be downloaded as a PDF for your records. To update the payment method or billing email, open Settings > Billing > Payment method. Charges appear at the start of each monthly billing period; failed payments are retried automatically and the workspace owner is emailed.',
    tags: ['billing', 'invoice', 'invoices', 'receipt', 'payment', 'charge', 'card'],
  },
  {
    id: 'invite-your-team',
    title: 'Invite your team and manage seats',
    body: 'Admins can invite teammates from Settings > Members > Invite. Enter one or more email addresses and choose a role (admin or member); invitees receive an email link that expires after 7 days. Each accepted invite uses one seat on your plan. If you run out of seats, remove inactive members or upgrade your plan — pending invites do not count against your seat limit until they are accepted.',
    tags: ['invite', 'team', 'members', 'seats', 'roles', 'admin', 'add user'],
  },
  {
    id: 'connect-integrations',
    title: 'Connect integrations',
    body: 'Integrations are available on the Growth and Scale plans. Open Settings > Integrations, choose the app you want to connect, and authorise access with an account that has admin rights in that app. After connecting, automations can read and write data in the connected app. If a connection shows a warning, reconnect it from the same page — this usually means the authorising user\'s password or permissions changed.',
    tags: ['integrations', 'connect', 'apps', 'sync', 'authorise', 'authorize'],
  },
  {
    id: 'export-your-data',
    title: 'Export your data',
    body: 'Workspace owners can export workspace data from Settings > Data > Export. The export includes automations, members, and activity history as CSV and JSON files, and a download link is emailed to the owner when it is ready. Exports are available on every plan, including after cancellation during the 30-day data-retention window.',
    tags: ['export', 'data', 'download', 'csv', 'json', 'backup', 'gdpr'],
  },
  {
    id: 'cancel-your-plan',
    title: 'Cancel your plan',
    body: 'Workspace owners can cancel from Settings > Billing > Cancel plan. Cancellation takes effect at the end of the current billing period, so the workspace stays fully usable until then and no further charges are made. After cancellation, workspace data is retained for 30 days so you can export it or reactivate, then it is permanently deleted.',
    tags: ['cancel', 'cancellation', 'downgrade', 'close account', 'refund', 'billing'],
  },
  {
    id: 'api-keys',
    title: 'Create and manage API keys',
    body: 'Admins can create API keys under Settings > Developers > API keys. Give each key a name that says what it is for, copy it when it is shown (it is only displayed once), and store it in a secrets manager — never in client-side code or a public repository. Revoke a key immediately if it may have leaked; revoking takes effect right away and does not affect other keys.',
    tags: ['api', 'api key', 'api keys', 'developers', 'token', 'secret'],
  },
  {
    id: 'sync-troubleshooting',
    title: 'Troubleshooting sync problems',
    body: 'If data from a connected app looks stale, first check Settings > Integrations for a connection warning and reconnect the app if one is shown. Then open the automation\'s run history to see the last successful sync and any error message. Most sync delays clear within a few minutes; if runs keep failing with a permissions error, confirm the authorising account still has admin access in the connected app. If it still fails, create a support ticket with the automation name and the error text.',
    tags: ['sync', 'troubleshooting', 'stale', 'error', 'not updating', 'delay', 'failed'],
  },
];
