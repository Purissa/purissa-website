# Hostinger owner setup

These steps are for later, when authorized access is available. No production account changes have been made.

## Before setup

Confirm server-side Node.js and MySQL support in the hosting plan. Agree which GitHub account/repository will be authorized. Keep the repository private. Suitable Hostinger Account Sharing access can be granted instead of sharing a password.

Choose durable image storage first. R2 needs an owner-approved subscription/payment method. Local production storage needs Hostinger confirmation that a private directory outside deployment folders survives updates and is accessible to the app. The local demo needs neither service.

## Owner's initial steps

1. Create a MySQL database and user. Keep the database name, host and credentials private. The app creates its tables, not the database itself.
2. Generate a new production admin login with npm run admin:configure in an interactive local terminal. Enter the resulting configuration directly in Hostinger Environment Variables.
3. In Hostinger choose Websites, Create site, Web App. Start with a temporary domain and keep the existing live site available.
4. Import the authorized GitHub repository and choose the production branch. Limit repository authorization to what is needed.
5. Select the backend settings below. Override automatic Vite/React detection with Other: this app requires a running Node server.
6. Add the configuration described in CONFIGURATION.md, including the exact HTTPS origin and the selected storage settings.
7. Deploy and test /api/health, public pages and admin login before any domain cutover.

## Settings for this package

| Setting | Value |
|---|---|
| Framework | Other / server-side Node.js |
| Node | 24 LTS; 22.13+ also supported by the package |
| Repository root | ./ |
| Package manager | npm |
| Install command, if requested | npm ci |
| Build command | npm run build |
| Entry file, relative to repository root | build/server/index.js |
| Start command, if requested | npm start |
| Output directory, if required for the backend | . (complete runtime project, not only dist) |
| Health URL | /api/health |

Build output includes server modules, migrations, default metadata and frontend assets. Runtime dependencies are installed from the root package.json and lockfile. Do not deploy only the static dist directory. Leave a platform-supplied PORT alone; the production listener binds to 0.0.0.0. The original Sites identity/hosting manifest is absent from this migration copy.

## Import without a remote npm terminal

An export contains manifest.json, manifest.sha256 and objects/. The owner may upload it using authorized file transfer to a private directory outside deployment and public folders. Set INITIAL_IMPORT_DIR to its absolute path and restart. The app imports only into a fresh database. The same checksummed backup is skipped on later restarts, even after subsequent content edits. Remove the setting after verification. If a private directory is unavailable, agree another secure import method; never put a backup in public_html.

## Future updates

Reviewed pushes to the configured GitHub branch can deploy automatically. Saved content remains in MySQL and durable storage. Keep content backups; code rollback does not restore database content. Account, domain, environment and billing changes still require owner authorization.

Official setup reference:
https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/
