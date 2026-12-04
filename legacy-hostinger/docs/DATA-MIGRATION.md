# Data migration and rollback

## Current status

Only bundled defaults are in this prepared app. Live Sites/D1/R2 content has not been read, changed or copied during this preparation. Runtime content is separate from the source/deployment backup; saved events and uploaded images need a final authenticated export.

## Existing Sites export

Run npm run export:sites -- --out /absolute/new-export-folder. Provide the exact original HTTPS origin and existing admin credentials at the prompts. Password input is hidden. Unattended use may supply SITES_SOURCE_ORIGIN, SITES_ADMIN_USERNAME and SITES_ADMIN_PASSWORD through the process environment, never command arguments or committed files. The private Sites gate may require an authorized short-lived SITES_GATE_TOKEN. The tool does not bypass or change access settings.

The exporter reads original admin endpoints, including draft events and removed gallery records. Referenced images are downloaded sequentially, capped at five MB each, and checksummed. IDs, event dates/statuses, titles, hooks, captions and soft deletions are preserved. The old API does not expose upload-creation timestamps, so upload records use export time; exposed event/image timestamps are preserved.

Coverage includes all listed events, all general/gallery records, and their referenced uploads. Unreferenced/staged uploads, sessions, secrets and rate-limit history are excluded. The original event API has a 100-record limit; reaching it stops the exporter rather than silently truncating. A full export then requires authorized D1/R2 access or a separately approved source export endpoint. Original public files already travel with the source package.

Pause admin edits during export. Source access is read-only apart from opening and closing the exporter's own admin session.

## Format and restore

A backup is a private directory with manifest.json, manifest.sha256 and objects/<UUID>.bin. Keep it outside GitHub and public folders. Checksums detect corruption but do not authenticate an untrusted sender: import only authorized-source backups.

Run restore with --dry-run first. It validates records, identifiers, references, file paths, sizes, image types and checksums. Add --confirm-empty-target only for an unused target database. Restores refuse targets containing edited content or uploads. Missing objects are copied before content is inserted in a database transaction. A failed copy can leave private unreferenced objects but cannot publish partial content. An existing object with a different checksum stops the import.

Restore imports content and clears target sessions/rate limits. New production credentials are configured separately. A checksummed import ledger makes INITIAL_IMPORT_DIR startup imports idempotent: the same backup is not reapplied over later edits.

## Launch sequence

1. Confirm hosting plan, MySQL access, durable storage and domain ownership.
2. Deploy to a temporary HTTPS Hostinger address with new credentials.
3. Check public links, phone layouts, admin protection, preview-only edits and explicit saves.
4. Verify uploaded-image privacy, restart persistence and survival through redeployment.
5. Pause source admin edits; export the latest content and preserve an untouched copy.
6. Validate and import into a fresh database/private storage. Compare record counts and sample image checksums, including draft and removed records.
7. Configure the final origin, DNS and HTTPS. Verify secure cookies and origin protection on that address. The Hostinger public site does not use the old ChatGPT gate; the admin login remains protected.
8. Verify rejected consent, all four Pixel events and receipt in Meta Test events. Keep Pixel 1610335083745250; no follow/message/booking conversions are inferred from clicks.
9. Enable admin edits on only the active site. Retain the old deployment and data exports until acceptance.

## Rollback

Keep a known-good code release and content export. A code rollback does not undo database changes or restore uploaded objects. Use compatible schema changes and a separately verified content restore. Export edits made after cutover before falling back, rather than silently discarding them. Domain rollback and production restores require authorized owner access.
