BEGIN;

CREATE TABLE IF NOT EXISTS connections (
    id SERIAL PRIMARY KEY,
    startup_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    investor_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    initiated_by_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    request_message TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    responded_at TIMESTAMPTZ NULL,
    disconnected_at TIMESTAMPTZ NULL,
    CONSTRAINT ck_connections_distinct_participants CHECK (startup_user_id <> investor_user_id),
    CONSTRAINT ck_connections_initiator_is_participant
        CHECK (initiated_by_user_id IN (startup_user_id, investor_user_id)),
    CONSTRAINT ck_connections_status
        CHECK (status IN ('pending', 'accepted', 'declined', 'withdrawn', 'disconnected')),
    CONSTRAINT ck_connections_request_message_length
        CHECK (request_message IS NULL OR char_length(request_message) <= 500)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_connections_active_pair
    ON connections (startup_user_id, investor_user_id)
    WHERE status IN ('pending', 'accepted');
CREATE INDEX IF NOT EXISTS ix_connections_investor_status
    ON connections (investor_user_id, status);
CREATE INDEX IF NOT EXISTS ix_connections_startup_status
    ON connections (startup_user_id, status);

CREATE TABLE IF NOT EXISTS recommendation_feedback (
    id SERIAL PRIMARY KEY,
    requester_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    candidate_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    candidate_profile_id INTEGER NOT NULL,
    feedback_value VARCHAR(20) NOT NULL,
    reason VARCHAR(32) NULL,
    comment TEXT NULL,
    scoring_version VARCHAR(40) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_recommendation_feedback_requester_candidate
        UNIQUE (requester_user_id, candidate_user_id),
    CONSTRAINT ck_recommendation_feedback_value
        CHECK (feedback_value IN ('helpful', 'not_helpful')),
    CONSTRAINT ck_recommendation_feedback_reason
        CHECK (
            reason IS NULL OR reason IN (
                'industry_mismatch',
                'funding_stage_mismatch',
                'investment_range_mismatch',
                'geographic_mismatch',
                'insufficient_information',
                'other'
            )
        ),
    CONSTRAINT ck_recommendation_feedback_comment_length
        CHECK (comment IS NULL OR char_length(comment) <= 500)
);

CREATE INDEX IF NOT EXISTS ix_recommendation_feedback_requester
    ON recommendation_feedback (requester_user_id);
CREATE INDEX IF NOT EXISTS ix_recommendation_feedback_candidate
    ON recommendation_feedback (candidate_user_id);

CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    recipient_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    actor_user_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
    connection_id INTEGER NULL REFERENCES connections(id) ON DELETE CASCADE,
    type VARCHAR(32) NOT NULL,
    title VARCHAR(160) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_notifications_type
        CHECK (
            type IN (
                'connection_request',
                'connection_accepted',
                'connection_declined',
                'connection_withdrawn',
                'connection_disconnected'
            )
        )
);

CREATE INDEX IF NOT EXISTS ix_notifications_recipient_read_created
    ON notifications (recipient_user_id, is_read, created_at DESC);

COMMIT;
