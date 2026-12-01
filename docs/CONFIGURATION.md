# Configuration and image storage

Enter production configuration through Hostinger Environment Variables. Local tools can read a private .env. Filled configuration is ignored by Git and excluded from release packages. The Meta Pixel ID is public configuration, not an API credential.

| Variable | Purpose |
|---|---|
| NODE_ENV | production on Hostinger |
| PUBLIC_ORIGIN | Exact HTTPS origin, no path or trailing slash |
| HOST / PORT | Platform listener; production default bind is 0.0.0.0 |
| DB_DRIVER | mysql in production, sqlite for local demonstration |
| DB_HOST / DB_PORT | Database host; Hostinger local MySQL is normally 127.0.0.1:3306 |
| DB_NAME / DB_USER / DB_PASSWORD | Owner-created database and credentials |
| DB_TLS | true for verified TLS; local MySQL can use false |
| ADMIN_USERNAME | New production admin username |
| ADMIN_PASSWORD_HASH | Output of npm run admin:configure, never plaintext |
| ADMIN_RATE_KEY | Independent random security key from that command |
| TRUST_PROXY_HOPS | Default 0; configure only after verifying the hosting proxy chain |
| STORAGE_DRIVER | local or s3 |
| UPLOAD_DIR | Local only: absolute durable directory outside deployment folders |
| PERSISTENT_UPLOADS_CONFIRMED | true only after production persistence is verified |
| S3_ENDPOINT / S3_REGION / S3_BUCKET | Private bucket; R2 region is auto |
| S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY | Restricted server-side storage credentials |
| INITIAL_IMPORT_DIR | Optional private import folder, absolute and outside deployments |

npm run check validates settings without printing sensitive values. Checks deliberately fail until production credentials and storage are chosen.

## Local files

The demo stores content under .local/demo and ignores it in Git. UUID-addressed images are written atomically and served only through /media/:id. Draft/unreferenced images require an admin session. The upload directory is never served as a static folder.

Production local storage needs an explicit durable path outside the deployment tree. Confirm permissions, backup coverage, capacity and survival through redeployment with Hostinger. Deployment-managed hbuilds/public_html folders are not safe persistence locations.

## S3/R2

The prepared adapter uses the S3 SDK. Keep the bucket private; the server controls image access. Object keys remain events/<UUID>, including images selected in gallery/general slots. The adapter was tested with an S3-command test double, not a real R2 account. No subscription or billing setup was performed.

## Proxy handling

The server strips inbound CF-Connecting-IP and X-Purissa-Client-IP headers. TRUST_PROXY_HOPS=0 uses the immediate connection IP for login limits. This is conservative but can group visitors behind a hosting proxy. Change the hop count only after verifying how the host appends X-Forwarded-For and whether direct app connections are blocked. Do not blindly trust forwarding headers. PUBLIC_ORIGIN is the accepted mutation origin.

## Login

New production hashes use PBKDF2-SHA256, 600,000 iterations and a random salt. The old 100,000-iteration format remains readable locally but is rejected in production configuration. Sessions use random-token HttpOnly/SameSite Strict cookies; hashed tokens are stored in the database and expire after six hours. Rotating the admin hash invalidates old sessions. Writes need a session CSRF token. Marketing-cookie consent is separate from authentication.
