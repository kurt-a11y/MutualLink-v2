-- ============================================================
-- MutuaLink · MySQL schema (PHP + MySQL production build)
-- Mirrors the data model behind js/data.js one-to-one.
-- Engine: InnoDB · Charset: utf8mb4 · MySQL 8.0+ (JSON columns)
-- ============================================================
CREATE DATABASE IF NOT EXISTS mutualink CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE mutualink;

-- ---------- Reference tables ----------
CREATE TABLE branches (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code        VARCHAR(16)  NOT NULL UNIQUE,
  name        VARCHAR(120) NOT NULL,
  address     VARCHAR(255) NOT NULL,
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE products (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code            VARCHAR(24)   NOT NULL UNIQUE,
  name            VARCHAR(120)  NOT NULL,
  category        VARCHAR(60)   NOT NULL,
  description     TEXT          NOT NULL,
  premium_amount  DECIMAL(12,2) NOT NULL,
  coverage_amount DECIMAL(14,2) NOT NULL,
  is_active       TINYINT(1)    NOT NULL DEFAULT 1
) ENGINE=InnoDB;

-- ---------- Users & authentication ----------
-- password_hash is produced by PHP password_hash() and checked with password_verify().
CREATE TABLE users (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username      VARCHAR(64)  NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('admin','staff','member','applicant') NOT NULL,
  full_name     VARCHAR(160) NOT NULL,
  email         VARCHAR(160) NULL,
  employee_id   VARCHAR(32)  NULL,
  branch_id     INT UNSIGNED NULL,
  is_active     TINYINT(1)   NOT NULL DEFAULT 1,
  last_login_at DATETIME     NULL,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_branch FOREIGN KEY (branch_id) REFERENCES branches(id),
  INDEX idx_users_employee (employee_id)
) ENGINE=InnoDB;

-- Optional DB-backed sessions (if not relying solely on native PHP session files).
CREATE TABLE sessions (
  id         CHAR(64)     PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  expires_at DATETIME     NOT NULL,
  created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE password_resets (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  code       VARCHAR(8)   NOT NULL,
  expires_at DATETIME     NOT NULL,
  used_at    DATETIME     NULL,
  created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_resets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------- Membership applications (KGI-MBA Form No. 01) ----------
CREATE TABLE applications (
  id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  reference_no      VARCHAR(32)  NOT NULL UNIQUE,
  applicant_user_id INT UNSIGNED NULL,
  branch_id         INT UNSIGNED NOT NULL,
  status            ENUM('submitted','under_review','incomplete','correction_requested','approved','rejected') NOT NULL DEFAULT 'submitted',
  last_name         VARCHAR(80)  NOT NULL,
  first_name        VARCHAR(80)  NOT NULL,
  middle_name       VARCHAR(80)  NULL,
  suffix            VARCHAR(16)  NULL,
  birth_date        DATE         NOT NULL,
  birth_place       VARCHAR(120) NULL,
  gender            VARCHAR(16)  NOT NULL,
  civil_status      VARCHAR(16)  NOT NULL,
  nationality       VARCHAR(40)  NOT NULL DEFAULT 'Filipino',
  address           VARCHAR(255) NOT NULL,
  barangay          VARCHAR(120) NULL,
  city              VARCHAR(120) NOT NULL,
  province          VARCHAR(120) NOT NULL,
  zip_code          VARCHAR(10)  NULL,
  mobile            VARCHAR(20)  NOT NULL,
  email             VARCHAR(160) NULL,
  occupation        VARCHAR(120) NULL,
  monthly_income    DECIMAL(12,2) NULL,
  product_codes     JSON         NOT NULL,   -- ["BLIP","CLIP","HAPI"]
  spouse            JSON         NULL,       -- {lastName, firstName, middleName, birthDate, occupation, contactNo}
  dependents        JSON         NOT NULL,   -- [{name, relationship, birthDate}]
  beneficiaries     JSON         NOT NULL,   -- [{name, relationship, birthDate, sharePercent, type: primary|secondary}]
  consents          JSON         NOT NULL,   -- {declarationTruth, dataPrivacyConsent, cicDisclosureConsent, signedName, signedDate}
  documents         JSON         NOT NULL,   -- [{type, label, fileName, fileSize, uploadedAt, verified: true|false|null, note}]
  remarks           TEXT         NULL,
  reviewed_by_id    INT UNSIGNED NULL,
  reviewed_at       DATETIME     NULL,
  submitted_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_app_user     FOREIGN KEY (applicant_user_id) REFERENCES users(id),
  CONSTRAINT fk_app_branch   FOREIGN KEY (branch_id)         REFERENCES branches(id),
  CONSTRAINT fk_app_reviewer FOREIGN KEY (reviewed_by_id)    REFERENCES users(id),
  INDEX idx_app_status (status),
  INDEX idx_app_branch (branch_id),
  INDEX idx_app_name (last_name, first_name)
) ENGINE=InnoDB;

CREATE TABLE application_history (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_id INT UNSIGNED NOT NULL,
  from_status    VARCHAR(32)  NULL,
  to_status      VARCHAR(32)  NOT NULL,
  remarks        TEXT         NULL,
  changed_by_id  INT UNSIGNED NULL,
  changed_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_hist_app  FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
  CONSTRAINT fk_hist_user FOREIGN KEY (changed_by_id)  REFERENCES users(id),
  INDEX idx_hist_app (application_id)
) ENGINE=InnoDB;

-- ---------- Members ----------
CREATE TABLE members (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  member_no       VARCHAR(32)  NOT NULL UNIQUE,
  application_id  INT UNSIGNED NULL,
  user_id         INT UNSIGNED NULL,
  branch_id       INT UNSIGNED NOT NULL,
  last_name       VARCHAR(80)  NOT NULL,
  first_name      VARCHAR(80)  NOT NULL,
  middle_name     VARCHAR(80)  NULL,
  birth_date      DATE         NOT NULL,
  gender          VARCHAR(16)  NOT NULL,
  civil_status    VARCHAR(16)  NOT NULL,
  address         VARCHAR(255) NOT NULL,
  city            VARCHAR(120) NOT NULL,
  province        VARCHAR(120) NOT NULL,
  mobile          VARCHAR(20)  NOT NULL,
  email           VARCHAR(160) NULL,
  occupation      VARCHAR(120) NULL,
  product_codes   JSON         NOT NULL,
  status          ENUM('active','inactive','lapsed') NOT NULL DEFAULT 'active',
  membership_date DATE         NOT NULL,
  approved_by_id  INT UNSIGNED NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_mem_app      FOREIGN KEY (application_id) REFERENCES applications(id),
  CONSTRAINT fk_mem_user     FOREIGN KEY (user_id)        REFERENCES users(id),
  CONSTRAINT fk_mem_branch   FOREIGN KEY (branch_id)      REFERENCES branches(id),
  CONSTRAINT fk_mem_approver FOREIGN KEY (approved_by_id) REFERENCES users(id),
  INDEX idx_mem_branch (branch_id),
  INDEX idx_mem_status (status),
  INDEX idx_mem_name (last_name, first_name)
) ENGINE=InnoDB;

-- ---------- Loans (monitoring only — no application/approval/disbursement processing) ----------
CREATE TABLE loans (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_no             VARCHAR(32)   NOT NULL UNIQUE,
  member_id           INT UNSIGNED  NOT NULL,
  principal_amount    DECIMAL(14,2) NOT NULL,
  interest_rate       DECIMAL(5,2)  NOT NULL,   -- % per annum, flat
  term_months         INT           NOT NULL,
  monthly_amortization DECIMAL(14,2) NOT NULL,
  total_payable       DECIMAL(14,2) NOT NULL,
  total_paid          DECIMAL(14,2) NOT NULL DEFAULT 0,
  outstanding_balance DECIMAL(14,2) NOT NULL,
  status              ENUM('active','fully_paid','overdue') NOT NULL DEFAULT 'active',
  purpose             VARCHAR(160)  NULL,
  release_date        DATE          NOT NULL,
  maturity_date       DATE          NOT NULL,
  next_due_date       DATE          NULL,
  created_at          DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_loan_member FOREIGN KEY (member_id) REFERENCES members(id),
  INDEX idx_loan_member (member_id),
  INDEX idx_loan_status (status),
  INDEX idx_loan_next_due (next_due_date)
) ENGINE=InnoDB;

CREATE TABLE loan_schedules (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_id        INT UNSIGNED  NOT NULL,
  installment_no INT           NOT NULL,
  due_date       DATE          NOT NULL,
  amount_due     DECIMAL(14,2) NOT NULL,
  paid_amount    DECIMAL(14,2) NOT NULL DEFAULT 0,
  status         ENUM('pending','partial','paid','overdue') NOT NULL DEFAULT 'pending',
  paid_date      DATE          NULL,
  CONSTRAINT fk_sched_loan FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE CASCADE,
  UNIQUE KEY uq_sched (loan_id, installment_no)
) ENGINE=InnoDB;

CREATE TABLE loan_payments (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_id        INT UNSIGNED  NOT NULL,
  amount         DECIMAL(14,2) NOT NULL,
  payment_date   DATE          NOT NULL,
  receipt_no     VARCHAR(40)   NOT NULL,
  method         VARCHAR(40)   NOT NULL DEFAULT 'Cash',
  remarks        VARCHAR(255)  NULL,
  recorded_by_id INT UNSIGNED  NULL,
  created_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pay_loan FOREIGN KEY (loan_id)        REFERENCES loans(id) ON DELETE CASCADE,
  CONSTRAINT fk_pay_user FOREIGN KEY (recorded_by_id) REFERENCES users(id),
  INDEX idx_pay_loan (loan_id),
  INDEX idx_pay_date (payment_date)
) ENGINE=InnoDB;

-- ---------- Notifications & audit trail ----------
CREATE TABLE notifications (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id        INT UNSIGNED NULL,
  application_id INT UNSIGNED NULL,
  title          VARCHAR(120) NOT NULL,
  message        TEXT         NOT NULL,
  is_read        TINYINT(1)   NOT NULL DEFAULT 0,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id)        REFERENCES users(id)        ON DELETE CASCADE,
  CONSTRAINT fk_notif_app  FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
  INDEX idx_notif_user (user_id, is_read)
) ENGINE=InnoDB;

CREATE TABLE audit_logs (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NULL,
  actor_name  VARCHAR(160) NULL,
  action      VARCHAR(64)  NOT NULL,   -- LOGIN, LOGIN_FAILED, APPLICATION_STATUS_CHANGE, DOCUMENT_VERIFIED, MEMBER_UPDATED, LOAN_PAYMENT_RECORDED, REPORT_GENERATED, USER_CREATED, ...
  entity_type VARCHAR(32)  NOT NULL,
  entity_id   VARCHAR(40)  NULL,
  details     JSON         NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(id),
  INDEX idx_audit_entity (entity_type, entity_id),
  INDEX idx_audit_created (created_at)
) ENGINE=InnoDB;

-- ---------- Reference data ----------
INSERT INTO branches (code, name, address) VALUES
  ('KGI-MBA', 'Subic Main Branch', 'Zambales'),
  

INSERT INTO products (code, name, category, description, premium_amount, coverage_amount) VALUES
  ('BLIP', 'Basic Life Insurance Plan',  'Natural or Accidental Death', 'Core MBA membership plan with life insurance coverage for the member.', 60.00,  10000.00),
  ('CLIP', 'Credit Life Insurance Plan', 'Credit Life', 'Covers the outstanding loan balance of the member in case of death or total disability.', 45.00, 10000.00),
  ('HAPI', 'Hospitalization Assistance Pamilya Insurance Plan', 'Health', 'Helps a member to pay for medical and confinement expenses when you are or your family admitted to a hospital for illness or injury.', 45.00, 3000.00),

-- Initial administrator account. Change the temporary password after first login.
-- Password hash generated with PHP password_hash() for Admin@123.
INSERT IGNORE INTO users (username, password_hash, role, full_name, email, employee_id, branch_id)
VALUES ('admin', '$2y$12$qnubdw.wyH1A6PolTFTTA.R4Tp8pf/HgAUJis4OlX3uBmA2Bt3zrO', 'admin', 'MutuaLink Administrator', 'admin@kgi-mba.org', 'KGI-ADM-001', 1);

-- ---------- Queries used by the dashboard / loan monitoring (same logic as js/data.js) ----------
-- Nightly / on-load status refresh:
--   UPDATE loan_schedules SET status='overdue' WHERE due_date < CURDATE() AND status IN ('pending','partial');
--   UPDATE loans l SET status='overdue' WHERE status='active'  AND EXISTS (SELECT 1 FROM loan_schedules s WHERE s.loan_id=l.id AND s.status='overdue');
--   UPDATE loans l SET status='active'  WHERE status='overdue' AND NOT EXISTS (SELECT 1 FROM loan_schedules s WHERE s.loan_id=l.id AND s.status='overdue');
-- Dashboard counters:
--   SELECT COUNT(*) FROM applications WHERE status IN ('submitted','under_review');                       -- pending
--   SELECT COUNT(*) FROM members WHERE status='active';                                                    -- approved members
--   SELECT COUNT(*) FROM applications WHERE status IN ('incomplete','correction_requested');               -- incomplete
--   SELECT COUNT(*) FROM loans WHERE status <> 'fully_paid';                                               -- active loan records
--   SELECT COUNT(*) FROM loans WHERE status='active' AND next_due_date BETWEEN CURDATE() AND CURDATE()+INTERVAL 7 DAY; -- due soon
--   SELECT COUNT(*) FROM loans WHERE status='overdue';                                                     -- overdue
