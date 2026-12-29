CREATE TABLE user_organizations (user_id TEXT NOT NULL REFERENCES users(user_id), organization_id TEXT NOT NULL REFERENCES organizations(organization_id), PRIMARY KEY (user_id, organization_id));
