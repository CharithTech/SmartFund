BEGIN;

CREATE OR REPLACE FUNCTION validate_connection_participant_roles()
RETURNS TRIGGER AS $$
DECLARE
    startup_role TEXT;
    investor_role TEXT;
BEGIN
    SELECT role INTO startup_role FROM users WHERE id = NEW.startup_user_id;
    SELECT role INTO investor_role FROM users WHERE id = NEW.investor_user_id;

    IF startup_role IS NULL OR startup_role <> 'startup' THEN
        RAISE EXCEPTION 'connection startup participant must be a startup account';
    END IF;
    IF investor_role IS NULL OR investor_role <> 'investor' THEN
        RAISE EXCEPTION 'connection investor participant must be an investor account';
    END IF;
    IF NEW.startup_user_id = NEW.investor_user_id THEN
        RAISE EXCEPTION 'connection participants must be different accounts';
    END IF;
    IF NEW.initiated_by_user_id NOT IN (NEW.startup_user_id, NEW.investor_user_id) THEN
        RAISE EXCEPTION 'connection initiator must be a participant';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_connection_participant_roles ON connections;
CREATE TRIGGER trg_validate_connection_participant_roles
BEFORE INSERT OR UPDATE OF startup_user_id, investor_user_id, initiated_by_user_id
ON connections
FOR EACH ROW EXECUTE FUNCTION validate_connection_participant_roles();

CREATE OR REPLACE FUNCTION prevent_connection_role_change()
RETURNS TRIGGER AS $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM connections
        WHERE (startup_user_id = NEW.id OR investor_user_id = NEW.id)
          AND NEW.role <> OLD.role
    ) THEN
        RAISE EXCEPTION 'account role cannot change while connection records exist';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_connection_role_change ON users;
CREATE TRIGGER trg_prevent_connection_role_change
BEFORE UPDATE OF role ON users
FOR EACH ROW EXECUTE FUNCTION prevent_connection_role_change();

COMMIT;
