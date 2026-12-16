-- V25：统一积分账本状态（预扣冻结 / 已结算 / 失败自动退分）与渠道充值归属表
ALTER TABLE usage_records ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'COMMITTED';
ALTER TABLE usage_records ADD COLUMN IF NOT EXISTS ref_id VARCHAR(64);
ALTER TABLE usage_records ADD COLUMN IF NOT EXISTS note VARCHAR(300) NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_usage_records_ref ON usage_records(ref_id);

-- 后台积分渠道管理：记录客户空间归属渠道/销售与人工充额流水
CREATE TABLE IF NOT EXISTS points_channel_records (
 id VARCHAR(36) PRIMARY KEY,
 client_id VARCHAR(36) NOT NULL REFERENCES clients(id),
 channel_name VARCHAR(80) NOT NULL DEFAULT '官方直客',
 sales_owner VARCHAR(80) NOT NULL DEFAULT '',
 delta_points BIGINT NOT NULL,
 note VARCHAR(300) NOT NULL DEFAULT '',
 created_by VARCHAR(100) NOT NULL,
 created_at TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_points_channel_client ON points_channel_records(client_id);
