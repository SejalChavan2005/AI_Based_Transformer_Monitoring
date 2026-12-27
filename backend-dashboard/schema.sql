CREATE TABLE IF NOT EXISTS transformers (
    transformer_id VARCHAR(10) PRIMARY KEY,
    cluster_id VARCHAR(10) NOT NULL,
    source_file VARCHAR(255),
    predicted_rul DOUBLE PRECISION,
    observations_used INTEGER DEFAULT 420,
    status VARCHAR(20) DEFAULT 'NORMAL',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS readings (
    id BIGSERIAL PRIMARY KEY,
    transformer_id VARCHAR(10) REFERENCES transformers(transformer_id),
    cluster_id VARCHAR(10) NOT NULL,
    reading_type VARCHAR(20) NOT NULL,
    reading_data JSONB NOT NULL,
    recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS alerts (
    id BIGSERIAL PRIMARY KEY,
    transformer_id VARCHAR(10) REFERENCES transformers(transformer_id),
    cluster_id VARCHAR(10) NOT NULL,
    parameter VARCHAR(50) NOT NULL,
    measured_value DOUBLE PRECISION,
    threshold_value DOUBLE PRECISION,
    alert_type VARCHAR(20),
    status VARCHAR(20) DEFAULT 'CRITICAL',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_readings_transformer
ON readings(transformer_id, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_alerts_transformer
ON alerts(transformer_id, created_at DESC);

INSERT INTO transformers (transformer_id, cluster_id)
VALUES
('T001', 'C1'), ('T002', 'C1'), ('T003', 'C1'),
('T004', 'C1'), ('T005', 'C1'),
('T006', 'C2'), ('T007', 'C2'), ('T008', 'C2'),
('T009', 'C2'), ('T010', 'C2'),
('T011', 'C3'), ('T012', 'C3'), ('T013', 'C3'),
('T014', 'C3'), ('T015', 'C3')
ON CONFLICT (transformer_id) DO NOTHING;