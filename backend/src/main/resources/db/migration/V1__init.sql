CREATE TABLE users (
    id CHAR(36) PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    display_name VARCHAR(120) NOT NULL,
    created_at TIMESTAMP NOT NULL
);

CREATE TABLE projects (
    id CHAR(36) PRIMARY KEY,
    owner_id CHAR(36) NOT NULL,
    name VARCHAR(200) NOT NULL,
    archived BOOLEAN NOT NULL DEFAULT FALSE,
    scene_json LONGTEXT NOT NULL,
    schema_version INT NOT NULL,
    revision INT NOT NULL DEFAULT 1,
    floor_count INT NOT NULL DEFAULT 1,
    thumbnail MEDIUMBLOB NULL,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_projects_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_projects_owner_archived ON projects (owner_id, archived, updated_at);

CREATE TABLE project_versions (
    id CHAR(36) PRIMARY KEY,
    project_id CHAR(36) NOT NULL,
    name VARCHAR(200) NOT NULL,
    scene_json LONGTEXT NOT NULL,
    schema_version INT NOT NULL,
    source_revision INT NOT NULL,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_versions_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX idx_versions_project_created ON project_versions (project_id, created_at);

CREATE TABLE assets (
    id CHAR(36) PRIMARY KEY,
    owner_id CHAR(36) NOT NULL,
    project_id CHAR(36) NULL,
    kind VARCHAR(16) NOT NULL,
    filename VARCHAR(255) NOT NULL,
    content_type VARCHAR(120) NOT NULL,
    size_bytes BIGINT NOT NULL,
    storage_key VARCHAR(120) NOT NULL UNIQUE,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_assets_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_assets_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
);

CREATE INDEX idx_assets_owner_project ON assets (owner_id, project_id);
