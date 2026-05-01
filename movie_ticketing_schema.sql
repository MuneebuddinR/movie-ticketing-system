-- Movie Ticketing System - Postgres DDL
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- =========================
-- Reference types
-- =========================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_kind') THEN
        CREATE TYPE user_kind AS ENUM ('client', 'admin');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_type') THEN
        CREATE TYPE payment_type AS ENUM ('credit_card', 'debit_card');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'movie_role_type') THEN
        CREATE TYPE movie_role_type AS ENUM ('actor', 'director', 'writer', 'producer');
    END IF;
END$$;

-- =========================
-- Users
-- =========================

CREATE TABLE IF NOT EXISTS app_user (
    user_id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email            CITEXT NOT NULL UNIQUE,
    password_hash    TEXT NOT NULL,
    user_kind        user_kind NOT NULL,
    created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS client (
    client_id                  BIGINT PRIMARY KEY
                               REFERENCES app_user(user_id)
                               ON DELETE CASCADE,
    full_name                  TEXT NOT NULL,
    address                    TEXT NOT NULL,
    interests                  TEXT,
    reward_program_enrolled    BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS admin (
    admin_id        BIGINT PRIMARY KEY
                    REFERENCES app_user(user_id)
                    ON DELETE CASCADE
);

CREATE OR REPLACE FUNCTION trg_check_client_user_kind()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_kind user_kind;
BEGIN
    SELECT user_kind INTO v_kind
    FROM app_user
    WHERE user_id = NEW.client_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'client_id % has no matching app_user row', NEW.client_id;
    END IF;

    IF v_kind <> 'client' THEN
        RAISE EXCEPTION 'app_user % must have user_kind=client', NEW.client_id;
    END IF;

    IF EXISTS (SELECT 1 FROM admin a WHERE a.admin_id = NEW.client_id) THEN
        RAISE EXCEPTION 'user % cannot be both client and admin', NEW.client_id;
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION trg_check_admin_user_kind()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_kind user_kind;
BEGIN
    SELECT user_kind INTO v_kind
    FROM app_user
    WHERE user_id = NEW.admin_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'admin_id % has no matching app_user row', NEW.admin_id;
    END IF;

    IF v_kind <> 'admin' THEN
        RAISE EXCEPTION 'app_user % must have user_kind=admin', NEW.admin_id;
    END IF;

    IF EXISTS (SELECT 1 FROM client c WHERE c.client_id = NEW.admin_id) THEN
        RAISE EXCEPTION 'user % cannot be both client and admin', NEW.admin_id;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS check_client_user_kind ON client;
CREATE TRIGGER check_client_user_kind
BEFORE INSERT OR UPDATE ON client
FOR EACH ROW
EXECUTE FUNCTION trg_check_client_user_kind();

DROP TRIGGER IF EXISTS check_admin_user_kind ON admin;
CREATE TRIGGER check_admin_user_kind
BEFORE INSERT OR UPDATE ON admin
FOR EACH ROW
EXECUTE FUNCTION trg_check_admin_user_kind();

-- =========================
-- Payment methods
-- =========================

CREATE TABLE IF NOT EXISTS payment_method (
    payment_method_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    client_id            BIGINT NOT NULL
                         REFERENCES client(client_id)
                         ON DELETE CASCADE,
    payment_type         payment_type NOT NULL,
    card_number          VARCHAR(32) NOT NULL,
    billing_address      TEXT,
    created_at           TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_payment_method_fields
        CHECK (
            (payment_type = 'credit_card' AND billing_address IS NOT NULL)
            OR
            (payment_type = 'debit_card' AND billing_address IS NULL)
        )
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_payment_method_client_card
    ON payment_method (client_id, card_number);

CREATE INDEX IF NOT EXISTS ix_payment_method_client
    ON payment_method (client_id);

-- =========================
-- Theater / Opening hours
-- =========================

CREATE TABLE IF NOT EXISTS theater (
    theater_id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    max_occupancy       INTEGER NOT NULL CHECK (max_occupancy > 0),
    is_3d               BOOLEAN NOT NULL DEFAULT FALSE,
    has_fancy_sound     BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS cinema_opening_hours (
    day_of_week         SMALLINT PRIMARY KEY CHECK (day_of_week BETWEEN 0 AND 6),
    opens_at            TIME NOT NULL,
    closes_at           TIME NOT NULL,
    CHECK (opens_at < closes_at)
);

INSERT INTO cinema_opening_hours (day_of_week, opens_at, closes_at)
VALUES
    (0, TIME '09:00', TIME '23:59'),
    (1, TIME '09:00', TIME '23:59'),
    (2, TIME '09:00', TIME '23:59'),
    (3, TIME '09:00', TIME '23:59'),
    (4, TIME '09:00', TIME '23:59'),
    (5, TIME '09:00', TIME '23:59'),
    (6, TIME '09:00', TIME '23:59')
ON CONFLICT (day_of_week) DO NOTHING;

-- =========================
-- Movies / languages
-- =========================

CREATE TABLE IF NOT EXISTS movie (
    movie_id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title               TEXT NOT NULL,
    major_studio        BOOLEAN NOT NULL DEFAULT FALSE,
    release_date        DATE NOT NULL,
    length_minutes      INTEGER NOT NULL CHECK (length_minutes > 0),
    original_language   VARCHAR(64) NOT NULL
);

CREATE TABLE IF NOT EXISTS movie_alt_language (
    movie_id            BIGINT NOT NULL
                        REFERENCES movie(movie_id)
                        ON DELETE CASCADE,
    language            VARCHAR(64) NOT NULL,
    PRIMARY KEY (movie_id, language)
);

CREATE INDEX IF NOT EXISTS ix_movie_title_lower
    ON movie ((lower(title)));

CREATE INDEX IF NOT EXISTS ix_movie_release_date
    ON movie (release_date);

-- =========================
-- Persons / roles / awards
-- =========================

CREATE TABLE IF NOT EXISTS person (
    person_id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name           TEXT NOT NULL,
    birth_date          DATE NOT NULL,
    biography           TEXT
);

CREATE TABLE IF NOT EXISTS movie_role (
    role_id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    person_id           BIGINT NOT NULL
                        REFERENCES person(person_id)
                        ON DELETE CASCADE,
    movie_id            BIGINT NOT NULL
                        REFERENCES movie(movie_id)
                        ON DELETE CASCADE,
    role_type           movie_role_type NOT NULL,
    character_name      TEXT,
    CONSTRAINT chk_character_name_for_actor
        CHECK (
            (role_type = 'actor' AND character_name IS NOT NULL)
            OR
            (role_type IN ('director', 'writer', 'producer') AND character_name IS NULL)
        )
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_movie_role_non_actor
    ON movie_role (person_id, movie_id, role_type)
    WHERE role_type IN ('director', 'writer', 'producer');

CREATE UNIQUE INDEX IF NOT EXISTS ux_movie_role_actor_character
    ON movie_role (person_id, movie_id, character_name)
    WHERE role_type = 'actor';

CREATE INDEX IF NOT EXISTS ix_movie_role_movie_role_type
    ON movie_role (movie_id, role_type);

CREATE INDEX IF NOT EXISTS ix_movie_role_person
    ON movie_role (person_id);

CREATE TABLE IF NOT EXISTS award (
    award_id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    person_id           BIGINT NOT NULL
                        REFERENCES person(person_id)
                        ON DELETE CASCADE,
    movie_id            BIGINT NOT NULL
                        REFERENCES movie(movie_id)
                        ON DELETE CASCADE,
    award_title         TEXT NOT NULL,
    award_year          INTEGER NOT NULL,
    role_type           movie_role_type NOT NULL,
    CONSTRAINT chk_award_year
        CHECK (award_year BETWEEN 1888 AND EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER + 1)
);

CREATE INDEX IF NOT EXISTS ix_award_person
    ON award (person_id);

CREATE INDEX IF NOT EXISTS ix_award_movie
    ON award (movie_id);

CREATE OR REPLACE FUNCTION trg_validate_award_role()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM movie_role mr
        WHERE mr.person_id = NEW.person_id
          AND mr.movie_id = NEW.movie_id
          AND mr.role_type = NEW.role_type
    ) THEN
        RAISE EXCEPTION
            'Award must reference an existing role for the same person/movie/role_type';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_award_role ON award;
CREATE TRIGGER validate_award_role
BEFORE INSERT OR UPDATE ON award
FOR EACH ROW
EXECUTE FUNCTION trg_validate_award_role();

-- =========================
-- Screenings
-- =========================

CREATE TABLE IF NOT EXISTS screening (
    screening_id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    movie_id            BIGINT NOT NULL
                        REFERENCES movie(movie_id)
                        ON DELETE RESTRICT,
    theater_id          BIGINT NOT NULL
                        REFERENCES theater(theater_id)
                        ON DELETE RESTRICT,
    start_time          TIMESTAMP NOT NULL,
    end_time            TIMESTAMP NOT NULL,
    CHECK (end_time > start_time),
    CHECK (start_time::date = end_time::date)
);

ALTER TABLE screening
    DROP CONSTRAINT IF EXISTS ex_screening_no_overlap;

ALTER TABLE screening
    ADD CONSTRAINT ex_screening_no_overlap
    EXCLUDE USING gist (
        theater_id WITH =,
        tsrange(start_time, end_time, '[)') WITH &&
    );

CREATE INDEX IF NOT EXISTS ix_screening_movie_start
    ON screening (movie_id, start_time);

CREATE INDEX IF NOT EXISTS ix_screening_theater_start
    ON screening (theater_id, start_time);

CREATE OR REPLACE FUNCTION trg_check_screening_open_hours()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_opens   TIME;
    v_closes  TIME;
    v_dow     SMALLINT;
BEGIN
    v_dow := EXTRACT(DOW FROM NEW.start_time)::SMALLINT;

    SELECT opens_at, closes_at
    INTO v_opens, v_closes
    FROM cinema_opening_hours
    WHERE day_of_week = v_dow;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No opening hours defined for day_of_week=%', v_dow;
    END IF;

    IF NEW.start_time::time < v_opens OR NEW.end_time::time > v_closes THEN
        RAISE EXCEPTION 'Screening (%) - (%) is outside opening hours % - %',
            NEW.start_time, NEW.end_time, v_opens, v_closes;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS check_screening_open_hours ON screening;
CREATE TRIGGER check_screening_open_hours
BEFORE INSERT OR UPDATE ON screening
FOR EACH ROW
EXECUTE FUNCTION trg_check_screening_open_hours();

-- =========================
-- Ticket sales
-- =========================

CREATE TABLE IF NOT EXISTS ticket_sale (
    sale_id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    screening_id             BIGINT NOT NULL
                             REFERENCES screening(screening_id)
                             ON DELETE RESTRICT,
    client_id                BIGINT
                             REFERENCES client(client_id)
                             ON DELETE SET NULL,
    payment_method_id        BIGINT
                             REFERENCES payment_method(payment_method_id)
                             ON DELETE RESTRICT,
    quantity                 INTEGER NOT NULL CHECK (quantity > 0),
    reward_tickets_applied   INTEGER NOT NULL DEFAULT 0 CHECK (reward_tickets_applied >= 0),
    unit_price_cents         INTEGER NOT NULL CHECK (unit_price_cents > 0),
    purchased_at             TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    total_amount_cents       INTEGER GENERATED ALWAYS AS (
                                 (quantity - reward_tickets_applied) * unit_price_cents
                             ) STORED,
    CONSTRAINT chk_registered_vs_anonymous_sale
        CHECK (
            (client_id IS NULL AND payment_method_id IS NULL AND reward_tickets_applied = 0)
            OR
            (client_id IS NOT NULL AND payment_method_id IS NOT NULL)
        ),
    CONSTRAINT chk_reward_ticket_count
        CHECK (reward_tickets_applied <= quantity)
);

CREATE INDEX IF NOT EXISTS ix_ticket_sale_screening
    ON ticket_sale (screening_id);

CREATE INDEX IF NOT EXISTS ix_ticket_sale_client
    ON ticket_sale (client_id);

CREATE INDEX IF NOT EXISTS ix_ticket_sale_purchased_at
    ON ticket_sale (purchased_at);

CREATE OR REPLACE FUNCTION calc_screening_ticket_price(p_screening_id BIGINT)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    v_is_3d            BOOLEAN;
    v_has_fancy_sound  BOOLEAN;
    v_major_studio     BOOLEAN;
    v_release_date     DATE;
    v_screening_date   DATE;
    v_price            NUMERIC := 1500;
BEGIN
    SELECT t.is_3d,
           t.has_fancy_sound,
           m.major_studio,
           m.release_date,
           s.start_time::date
    INTO v_is_3d,
         v_has_fancy_sound,
         v_major_studio,
         v_release_date,
         v_screening_date
    FROM screening s
    JOIN theater t ON t.theater_id = s.theater_id
    JOIN movie m   ON m.movie_id = s.movie_id
    WHERE s.screening_id = p_screening_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Unknown screening_id %', p_screening_id;
    END IF;

    IF v_is_3d THEN
        v_price := v_price + 500;
    END IF;

    IF v_has_fancy_sound THEN
        v_price := v_price + 300;
    END IF;

    IF v_major_studio THEN
        v_price := v_price + 300;
    END IF;

    IF v_release_date <= (v_screening_date - INTERVAL '2 years')::date THEN
        v_price := ROUND(v_price * 0.60);
    ELSIF v_release_date <= (v_screening_date - INTERVAL '2 months')::date THEN
        v_price := ROUND(v_price * 0.80);
    END IF;

    RETURN v_price::INTEGER;
END;
$$;

CREATE OR REPLACE FUNCTION trg_validate_ticket_sale()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_max_occupancy   INTEGER;
    v_sold_tickets    INTEGER;
BEGIN
    -- Serialize updates for the same screening to make the capacity check safe.
    PERFORM 1
    FROM screening
    WHERE screening_id = NEW.screening_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Unknown screening_id %', NEW.screening_id;
    END IF;

    IF NEW.payment_method_id IS NOT NULL AND NOT EXISTS (
        SELECT 1
        FROM payment_method pm
        WHERE pm.payment_method_id = NEW.payment_method_id
          AND pm.client_id = NEW.client_id
    ) THEN
        RAISE EXCEPTION 'payment_method_id % does not belong to client_id %',
            NEW.payment_method_id, NEW.client_id;
    END IF;

    IF NEW.reward_tickets_applied > 0 AND NOT EXISTS (
        SELECT 1
        FROM client c
        WHERE c.client_id = NEW.client_id
          AND c.reward_program_enrolled = TRUE
    ) THEN
        RAISE EXCEPTION 'reward_tickets_applied requires an enrolled registered client';
    END IF;

    NEW.unit_price_cents := calc_screening_ticket_price(NEW.screening_id);

    SELECT t.max_occupancy
    INTO v_max_occupancy
    FROM screening s
    JOIN theater t ON t.theater_id = s.theater_id
    WHERE s.screening_id = NEW.screening_id;

    SELECT COALESCE(SUM(ts.quantity), 0)
    INTO v_sold_tickets
    FROM ticket_sale ts
    WHERE ts.screening_id = NEW.screening_id
      AND ts.sale_id <> COALESCE(NEW.sale_id, -1);

    IF v_sold_tickets + NEW.quantity > v_max_occupancy THEN
        RAISE EXCEPTION
            'Sale would exceed capacity for screening % (capacity %, already sold %, requested %)',
            NEW.screening_id, v_max_occupancy, v_sold_tickets, NEW.quantity;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_ticket_sale ON ticket_sale;
CREATE TRIGGER validate_ticket_sale
BEFORE INSERT OR UPDATE ON ticket_sale
FOR EACH ROW
EXECUTE FUNCTION trg_validate_ticket_sale();

-- =========================
-- Helpful views
-- =========================

CREATE OR REPLACE VIEW screening_availability AS
SELECT
    s.screening_id,
    s.movie_id,
    m.title,
    s.theater_id,
    t.max_occupancy,
    s.start_time,
    s.end_time,
    t.is_3d,
    t.has_fancy_sound,
    calc_screening_ticket_price(s.screening_id) AS current_unit_price_cents,
    COALESCE(SUM(ts.quantity), 0) AS sold_tickets,
    t.max_occupancy - COALESCE(SUM(ts.quantity), 0) AS remaining_seats,
    ROUND(
        100.0 * COALESCE(SUM(ts.quantity), 0) / NULLIF(t.max_occupancy, 0),
        2
    ) AS occupancy_rate_pct
FROM screening s
JOIN movie m   ON m.movie_id = s.movie_id
JOIN theater t ON t.theater_id = s.theater_id
LEFT JOIN ticket_sale ts ON ts.screening_id = s.screening_id
GROUP BY s.screening_id, s.movie_id, m.title, s.theater_id, t.max_occupancy,
         s.start_time, s.end_time, t.is_3d, t.has_fancy_sound;

CREATE OR REPLACE VIEW client_reward_status AS
SELECT
    c.client_id,
    c.full_name,
    c.reward_program_enrolled,
    COALESCE(SUM(ts.quantity), 0) AS total_tickets_bought,
    COALESCE(SUM(ts.quantity - ts.reward_tickets_applied), 0) AS paid_tickets_bought,
    COALESCE(SUM(ts.reward_tickets_applied), 0) AS free_tickets_used,
    FLOOR(COALESCE(SUM(ts.quantity - ts.reward_tickets_applied), 0) / 10.0)::INTEGER AS free_tickets_earned,
    GREATEST(
        0,
        FLOOR(COALESCE(SUM(ts.quantity - ts.reward_tickets_applied), 0) / 10.0)::INTEGER
        - COALESCE(SUM(ts.reward_tickets_applied), 0)::INTEGER
    ) AS free_tickets_available
FROM client c
LEFT JOIN ticket_sale ts
       ON ts.client_id = c.client_id
GROUP BY c.client_id, c.full_name, c.reward_program_enrolled;

CREATE OR REPLACE VIEW revenue_by_screening AS
SELECT
    ts.screening_id,
    SUM(ts.total_amount_cents) AS revenue_cents,
    SUM(ts.quantity) AS tickets_sold,
    MIN(ts.purchased_at) AS first_sale_at,
    MAX(ts.purchased_at) AS last_sale_at
FROM ticket_sale ts
GROUP BY ts.screening_id;
