# Expired TLS certificate

## Symptoms

Clients (browsers, other services, health checks) suddenly fail to connect over HTTPS with certificate
errors like "certificate has expired" or "NET::ERR_CERT_DATE_INVALID". This usually affects every
request to a service at once, right at the moment the certificate's expiry date passes, and it looks
like a total outage even though the application itself is running fine.

## How to check

1. Check the certificate's expiry date for the affected domain/service (e.g. `openssl s_client` or the
   browser's certificate viewer). If the expiry date is in the past, that confirms the cause.
2. Confirm the failure is at the TLS handshake layer, not the application: the service process is
   healthy and responds on plain HTTP or internally, but HTTPS clients are rejected before any request
   reaches the app.
3. Check whether certificate auto-renewal (if configured) ran and failed, and look for renewal error
   logs.

## Fix

Issue and install a new certificate, then reload or restart the proxy/service so it picks up the new
cert. Fix the renewal automation so this does not recur. Note: OpsPilot does not currently simulate this
scenario and has no action tool for it — this runbook exists only as a distractor for the retrieval
system.
