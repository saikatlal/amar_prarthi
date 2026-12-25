-- ============================================================================
-- কুলাঘাট ইউনিয়ন পরিষদ — মোঃ ইদ্রিস আলী পোর্টাল
-- MySQL / MariaDB SQL Schema (Optional reference for phpMyAdmin import)
-- Note: The Node.js app automatically uses built-in SQLite (data/kulaghat.db).
-- ============================================================================

CREATE TABLE IF NOT EXISTS voters (
  id VARCHAR(64) PRIMARY KEY,
  serial VARCHAR(32) DEFAULT '',
  name VARCHAR(255) NOT NULL,
  father VARCHAR(255) DEFAULT '',
  mother VARCHAR(255) DEFAULT '',
  ward VARCHAR(16) DEFAULT '',
  voter_no VARCHAR(64) DEFAULT '',
  village VARCHAR(255) DEFAULT '',
  center VARCHAR(255) DEFAULT '',
  voter_no_norm VARCHAR(64) DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_voters_name (name),
  INDEX idx_voters_ward (ward),
  INDEX idx_voters_no_norm (voter_no_norm)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS messages (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  phone VARCHAR(64) NOT NULL,
  ward VARCHAR(64) DEFAULT '',
  topic VARCHAR(128) DEFAULT '',
  message TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_messages_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_sessions (
  token VARCHAR(128) PRIMARY KEY,
  expires_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS meta (
  `key` VARCHAR(64) PRIMARY KEY,
  `value` TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sample Demo Records (নমুনা ডেটা)
INSERT INTO voters (id, serial, name, father, mother, ward, voter_no, village, center, voter_no_norm)
VALUES
  ('demo-1', '০০১', 'মোঃ আব্দুর রহিম (নমুনা)', 'মৃত করিম উদ্দিন', 'মোছাঃ আমেনা বেগম', '১', '5201000101', 'কুলাঘাট বাজার', 'কুলাঘাট সরকারি প্রাথমিক বিদ্যালয়', '5201000101'),
  ('demo-2', '০১২', 'মোছাঃ ফাতেমা খাতুন (নমুনা)', 'মোঃ জব্বার আলী', 'মোছাঃ রাবেয়া বেগম', '২', '5201000212', 'বড়বাড়ি', 'বড়বাড়ি সরকারি প্রাথমিক বিদ্যালয়', '5201000212'),
  ('demo-3', '০২৫', 'মোঃ সাইফুল ইসলাম (নমুনা)', 'মোঃ নুরুল হক', 'মোছাঃ হাজেরা বেগম', '৩', '5201000325', 'কুলাঘাট উত্তর', 'কুলাঘাট উচ্চ বিদ্যালয়', '5201000325'),
  ('demo-4', '০৩৯', 'মোছাঃ সালমা আক্তার (নমুনা)', 'মোঃ রফিকুল ইসলাম', 'মোছাঃ মনোয়ারা বেগম', '৫', '5201000539', 'পূর্ব কুলাঘাট', 'পূর্ব কুলাঘাট সরকারি প্রাথমিক বিদ্যালয়', '5201000539'),
  ('demo-5', '০৪৮', 'মোঃ কামরুল হাসান (নমুনা)', 'মোঃ আবুল কালাম', 'মোছাঃ জরিনা বেগম', '৭', '5201000748', 'পশ্চিম কুলাঘাট', 'পশ্চিম কুলাঘাট দাখিল মাদ্রাসা', '5201000748'),
  ('demo-6', '০৬২', 'শ্রী সুমন চন্দ্র রায় (নমুনা)', 'শ্রী হরেন্দ্র নাথ রায়', 'শ্রীমতী মালতী রানী', '৯', '5201000962', 'দক্ষিণ কুলাঘাট', 'দক্ষিণ কুলাঘাট সরকারি প্রাথমিক বিদ্যালয়', '5201000962')
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO meta (`key`, `value`) VALUES ('is_demo', '1')
ON DUPLICATE KEY UPDATE `value` = VALUES(`value`);
