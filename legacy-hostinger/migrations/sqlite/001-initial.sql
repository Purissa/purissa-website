CREATE TABLE IF NOT EXISTS `events` (
  `id` TEXT PRIMARY KEY,
  `title` TEXT NOT NULL,
  `hook` TEXT NOT NULL,
  `start_date` TEXT NOT NULL,
  `end_date` TEXT NOT NULL,
  `caption` TEXT NOT NULL,
  `images_json` TEXT NOT NULL,
  `status` TEXT NOT NULL DEFAULT 'draft',
  `created_at` INTEGER NOT NULL,
  `updated_at` INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS `admin_sessions` (
  `token_hash` TEXT PRIMARY KEY,
  `csrf` TEXT NOT NULL,
  `credential_version` TEXT NOT NULL,
  `expires_at` INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS `login_attempts` (
  `key` TEXT PRIMARY KEY,
  `attempts` INTEGER NOT NULL DEFAULT 0,
  `window_start` INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS `uploads` (
  `id` TEXT PRIMARY KEY,
  `object_key` TEXT NOT NULL,
  `mime` TEXT NOT NULL,
  `size` INTEGER NOT NULL,
  `created_at` INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS `site_images` (
  `id` TEXT PRIMARY KEY,
  `kind` TEXT NOT NULL,
  `src` TEXT NOT NULL,
  `upload_id` TEXT,
  `title` TEXT NOT NULL,
  `alt` TEXT NOT NULL,
  `caption` TEXT NOT NULL,
  `position` INTEGER NOT NULL,
  `deleted` INTEGER NOT NULL DEFAULT 0,
  `updated_at` INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS content_imports (checksum TEXT PRIMARY KEY, imported_at INTEGER NOT NULL);
