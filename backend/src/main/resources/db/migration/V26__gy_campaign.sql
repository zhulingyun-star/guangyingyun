CREATE TABLE gy_campaign (
 id VARCHAR(36) PRIMARY KEY, client_id VARCHAR(36) NOT NULL REFERENCES clients(id),
 name VARCHAR(150) NOT NULL, period VARCHAR(150) NOT NULL, description TEXT NOT NULL,
 status VARCHAR(20) NOT NULL, creator VARCHAR(100) NOT NULL,
 created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP NOT NULL
);
CREATE INDEX gy_campaign_client ON gy_campaign(client_id);
CREATE TABLE gy_campaign_asset (
 campaign_id VARCHAR(36) REFERENCES gy_campaign(id) ON DELETE CASCADE,
 asset_id VARCHAR(36) REFERENCES assets(id) ON DELETE CASCADE,
 PRIMARY KEY(campaign_id,asset_id)
);
CREATE TABLE gy_campaign_project (
 campaign_id VARCHAR(36) NOT NULL REFERENCES gy_campaign(id) ON DELETE CASCADE,
 project_id VARCHAR(36) PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE
);
