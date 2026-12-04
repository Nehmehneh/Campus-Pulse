-- Campus Pulse - database schema (Member 1: users, resources, sessions)
--
-- Run with:   mysql -u <user> -p < database/schema.sql
-- or:         npm run db:setup      (runs schema.sql and seed.sql using your .env)
--
-- Shared-table notice for Member 2 / Member 3:
--   * Reports / votes / reputation tables should reference users(id) and
--     resources(id) with FOREIGN KEYs. Both ids are INT UNSIGNED.
--   * Please do not rename or change the columns below without telling the team;
--     propose changes in docs/API.md first.

CREATE DATABASE IF NOT EXISTS `campus_pulse`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `campus_pulse`;

-- ---------------------------------------------------------------------------
-- users: one row per account. Passwords are stored ONLY as scrypt hashes.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(254) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('student', 'admin') NOT NULL DEFAULT 'student',
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- resources: campus study areas, computer labs, printers and cafeterias.
-- Resources are never deleted by the app; admins deactivate them (is_active = 0)
-- so that old reports that point at them stay valid.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS resources (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name          VARCHAR(120) NOT NULL,
  category      ENUM('study_area', 'computer_lab', 'printer', 'cafeteria') NOT NULL,
  building      VARCHAR(100) NOT NULL,
  location      VARCHAR(150) NOT NULL,
  description   TEXT NULL,
  opening_hours VARCHAR(100) NULL,
  capacity      INT UNSIGNED NULL,
  is_active     TINYINT(1) NOT NULL DEFAULT 1,
  created_by    INT UNSIGNED NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_resources_name_building (name, building),
  KEY idx_resources_category (category),
  KEY idx_resources_active (is_active),
  CONSTRAINT fk_resources_created_by
    FOREIGN KEY (created_by) REFERENCES users (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- reports / votes (Member 2)
-- Reports remain available as history. Member 3 owns current-status expiry.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reports (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  resource_id INT UNSIGNED NOT NULL,
  user_id     INT UNSIGNED NOT NULL,
  `condition` VARCHAR(32) NOT NULL,
  comment     VARCHAR(500) NOT NULL DEFAULT '',
  is_hidden   TINYINT(1) NOT NULL DEFAULT 0,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_reports_resource_created (resource_id, created_at),
  KEY idx_reports_user_resource_created (user_id, resource_id, created_at),
  CONSTRAINT fk_reports_resource FOREIGN KEY (resource_id) REFERENCES resources (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_reports_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS votes (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  report_id  INT UNSIGNED NOT NULL,
  user_id    INT UNSIGNED NOT NULL,
  vote       ENUM('confirm', 'dispute') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_votes_report_user (report_id, user_id),
  KEY idx_votes_user (user_id),
  CONSTRAINT fk_votes_report FOREIGN KEY (report_id) REFERENCES reports (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_votes_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- sessions: server-side login sessions (used by express-mysql-session).
-- The browser only holds a random, signed session id; user data stays here.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
  session_id VARCHAR(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  expires    INT UNSIGNED NOT NULL,
  data       MEDIUMTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin,
  PRIMARY KEY (session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
