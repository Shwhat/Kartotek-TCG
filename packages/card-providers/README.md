# Server-side price adapter

Build ../shared-contracts first, then run node --test provider.test.mjs.
The trusted host supplies a rights-reviewed catalog reader and an account/server
scope. The reader returns prices in integer USD cents or a notModified result
for an ETag. Mark only transient errors retryable. No network reader is enabled.
Search, bulk, images, symbols, rulings and sealed queries remain unsupported.
Identity is namespace-specific. No implicit crosswalk or redistribution.
