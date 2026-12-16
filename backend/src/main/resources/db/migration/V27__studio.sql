CREATE TABLE studio_publications (
 job_id VARCHAR(36) PRIMARY KEY REFERENCES jobs(id) ON DELETE CASCADE,
 client_id VARCHAR(36) NOT NULL REFERENCES clients(id),
 actor VARCHAR(100) NOT NULL, published_at TIMESTAMP NOT NULL
);
CREATE INDEX studio_pub_client ON studio_publications(client_id);
CREATE TABLE studio_groups (
 id VARCHAR(36) PRIMARY KEY, client_id VARCHAR(36) NOT NULL REFERENCES clients(id),
 name VARCHAR(100) NOT NULL, description TEXT NOT NULL, lead_name VARCHAR(100),
 created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP NOT NULL, UNIQUE(client_id,name)
);
CREATE TABLE studio_members (
 group_id VARCHAR(36) REFERENCES studio_groups(id) ON DELETE CASCADE,
 username VARCHAR(100) NOT NULL, PRIMARY KEY(group_id,username)
);
CREATE TABLE studio_links (
 a VARCHAR(36) REFERENCES studio_groups(id) ON DELETE CASCADE,
 b VARCHAR(36) REFERENCES studio_groups(id) ON DELETE CASCADE, PRIMARY KEY(a,b)
);
ALTER TABLE gy_campaign ADD COLUMN group_id VARCHAR(36) REFERENCES studio_groups(id) ON DELETE SET NULL;
CREATE TABLE studio_feishu (
 client_id VARCHAR(36) PRIMARY KEY REFERENCES clients(id),
 settings TEXT NOT NULL
);
