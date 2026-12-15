# Google sign-in fails

## Symptoms

Shoppers cannot sign in, so they cannot check out or see their orders. Browsing products still works.
Latency and the error rate of `orders` and `payments` stay normal.

## How to check

1. Run `search_logs(gateway, "warn", "sign-in", minutes)`. `Google sign-in is off` means the client ID
   or secret is missing.
2. Run `search_logs(gateway, "error", "Google sign-in failed", minutes)` for the reason Google gave.
3. Check that the redirect address set for the shop matches the one registered with Google.

## Fix

A person has to correct the Google client settings in `.env` and recreate `gateway`. OpsPilot has no
action for this, so the right proposal is `none`.
