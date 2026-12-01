CREATE TABLE IF NOT EXISTS `events` (
  `id` VARCHAR(64) PRIMARY KEY,
  `title` VARCHAR(120) NOT NULL,
  `hook` VARCHAR(240) NOT NULL,
  `start_date` VARCHAR(10) NOT NULL,
  `end_date` VARCHAR(10) NOT NULL,
  `caption` TEXT NOT NULL,
  `images_json` LONGTEXT NOT NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'draft',
  `created_at` BIGINT NOT NULL,
  `updated_at` BIGINT NOT NULL,
  INDEX events_status_date (status,start_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `admin_sessions` (
  `token_hash` VARCHAR(64) PRIMARY KEY,
  `csrf` VARCHAR(64) NOT NULL,
  `credential_version` VARCHAR(64) NOT NULL,
  `expires_at` BIGINT NOT NULL,
  INDEX sessions_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `login_attempts` (
  `key` VARCHAR(64) PRIMARY KEY,
  `attempts` INT NOT NULL DEFAULT 0,
  `window_start` BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `uploads` (
  `id` VARCHAR(64) PRIMARY KEY,
  `object_key` VARCHAR(255) NOT NULL,
  `mime` VARCHAR(64) NOT NULL,
  `size` BIGINT NOT NULL,
  `created_at` BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `site_images` (
  `id` VARCHAR(64) PRIMARY KEY,
  `kind` VARCHAR(16) NOT NULL,
  `src` VARCHAR(512) NOT NULL,
  `upload_id` VARCHAR(64) NULL,
  `title` VARCHAR(120) NOT NULL,
  `alt` VARCHAR(300) NOT NULL,
  `caption` TEXT NOT NULL,
  `position` INT NOT NULL,
  `deleted` TINYINT NOT NULL DEFAULT 0,
  `updated_at` BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS content_imports (checksum VARCHAR(64) PRIMARY KEY, imported_at BIGINT NOT NULL) ENGINE=InnoDB;
