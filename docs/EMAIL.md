# Pathworthy sign-in email

Requested sender: **Pathworthy <pathworthy@seolittleton.com>**. Provider: **Resend Free**; do not enable a paid upgrade or transactional overages for this setup.

Checked December 11, 2026: Resend’s free plan includes SMTP and a 100-email daily limit. Its Supabase guide requires a verified domain and an API key. See [pricing](https://resend.com/pricing) and [Supabase SMTP setup](https://resend.com/docs/send-with-supabase-smtp). Do not infer inbox delivery from an accepted SMTP request.

## Setup sequence

1. Sign in to Resend or complete its free registration. Check for an existing `seolittleton.com` domain before adding one.
2. Verify `seolittleton.com` with the exact DNS records Resend displays. Preserve existing MX, SPF, DKIM and DMARC records. Never replace a working mailbox MX record with a transactional sending record; use the provider’s designated sending/return-path subdomain. Avoid creating a second SPF record at an existing owner name.
3. Create a sending-only key restricted to that verified domain when the account supports that scope. Keep it in a secret manager or ignored `SMTP_PASS`; it is not a browser key.
4. In Supabase Authentication → Emails → SMTP Settings, set host `smtp.resend.com`, port `465`, user `resend`, password = the Resend key, sender email `pathworthy@seolittleton.com`, name `Pathworthy`. Keep email confirmation enabled.
5. Set the magic-link email subject to `Sign in to Pathworthy` and paste `supabase/templates/magic-link.html`. Use the Supabase `ConfirmationURL` template variable, not a fabricated link. Disable email click tracking/link rewriting for authentication messages.
6. Trigger one authorized sign-in email to the user’s test inbox. Verify both the Resend delivered event and actual inbox receipt, then complete sign-in in the originating browser. Check expiry/reuse behavior. An admin-created QA session is not an email-delivery test.

Status: `seolittleton.com` is verified in Resend. A sending-only key scoped to this domain is configured in Supabase SMTP, with the branded magic-link template. On December 11, 2026, a test requested from the local app arrived in the authorized Gmail inbox from `pathworthy@seolittleton.com` with subject `Sign in to Pathworthy`; Gmail reported SPF, DKIM and DMARC pass. The link has not yet been used to verify the browser session. The production splash and waitlist are unchanged.
