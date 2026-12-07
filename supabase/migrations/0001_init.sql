-- Lab on Call — Supabase PostgreSQL 16 Initial Schema
-- Mirrors files/05-Database.md for deployment on Supabase

-- Extensions (in Supabase, extensions live in 'extensions' or 'public' schema)
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Enums
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('super_admin','operations','support_agent','content_manager');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE booking_status AS ENUM (
    'pending','confirmed','collector_assigned','on_the_way','sample_collected',
    'processing','report_ready','completed','cancelled','rejected','no_show'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE gender AS ENUM ('male','female','other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE booking_source AS ENUM ('web','admin','phone');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE item_type AS ENUM ('service','package');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE notif_channel AS ENUM ('whatsapp','sms','email');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE notif_status AS ENUM ('queued','sending','sent','failed','skipped');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE file_kind AS ENUM ('prescription','report');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Staff & security
CREATE TABLE IF NOT EXISTS users (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email            citext NOT NULL UNIQUE,
  full_name        text   NOT NULL,
  phone            text,
  password_hash    text   NOT NULL,
  role             user_role NOT NULL,
  is_active        boolean NOT NULL DEFAULT true,
  totp_secret      text,
  totp_enabled     boolean NOT NULL DEFAULT false,
  failed_attempts  smallint NOT NULL DEFAULT 0,
  locked_until     timestamptz,
  last_login_at    timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id               text PRIMARY KEY,
  user_id          bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at       timestamptz NOT NULL,
  last_active_at   timestamptz NOT NULL DEFAULT now(),
  ip_address       text,
  user_agent       text,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_sessions_user_idx ON admin_sessions (user_id);

CREATE TABLE IF NOT EXISTS password_resets (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  text   NOT NULL,
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS password_resets_user_idx ON password_resets (user_id);

CREATE TABLE IF NOT EXISTS blocked_phones (
  phone       text PRIMARY KEY CHECK (phone ~ '^\+923\d{9}$'),
  reason      text,
  blocked_by  bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      bigint REFERENCES users(id),
  action       text NOT NULL,
  entity_type  text NOT NULL,
  entity_id    text,
  before_data  jsonb,
  after_data   jsonb,
  ip_address   text,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_entity_idx ON audit_logs (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS audit_logs_user_idx ON audit_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_created_idx ON audit_logs (created_at DESC);

CREATE OR REPLACE FUNCTION audit_block_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_no_update ON audit_logs;
CREATE TRIGGER audit_no_update BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_block_change();

-- Media & Catalog
CREATE TABLE IF NOT EXISTS media (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  storage_key  text NOT NULL UNIQUE,
  url          text NOT NULL,
  alt_text     text,
  mime_type    text NOT NULL,
  width        integer,
  height       integer,
  size_bytes   integer NOT NULL,
  uploaded_by  bigint REFERENCES users(id),
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS categories (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name            text NOT NULL,
  slug            text NOT NULL UNIQUE,
  description     text,
  icon            text,
  image_id        bigint REFERENCES media(id) ON DELETE SET NULL,
  sort_order      integer NOT NULL DEFAULT 0,
  is_active       boolean NOT NULL DEFAULT true,
  seo_title       text,
  seo_description text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS services (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  category_id       bigint NOT NULL REFERENCES categories(id),
  name              text NOT NULL,
  slug              text NOT NULL UNIQUE,
  short_description text,
  description       text,
  sample_type       text,
  preparation       text,
  turnaround_text   text,
  price             integer NOT NULL CHECK (price >= 0),
  compare_at_price  integer CHECK (compare_at_price IS NULL OR compare_at_price >= price),
  keywords          text[]  NOT NULL DEFAULT '{}',
  image_id          bigint REFERENCES media(id) ON DELETE SET NULL,
  image_url         text,
  is_active         boolean NOT NULL DEFAULT true,
  is_featured       boolean NOT NULL DEFAULT false,
  sort_order        integer NOT NULL DEFAULT 0,
  seo_title         text,
  seo_description   text,
  deleted_at        timestamptz,
  created_by        bigint REFERENCES users(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS services_cat_idx ON services (category_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS services_feat_idx ON services (is_featured) WHERE is_active AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS services_name_trgm ON services USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS services_keywords_gin ON services USING gin (keywords);

CREATE TABLE IF NOT EXISTS packages (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name              text NOT NULL,
  slug              text NOT NULL UNIQUE,
  short_description text,
  description       text,
  price             integer NOT NULL CHECK (price >= 0),
  image_id          bigint REFERENCES media(id) ON DELETE SET NULL,
  image_url         text,
  is_active         boolean NOT NULL DEFAULT true,
  is_featured       boolean NOT NULL DEFAULT false,
  sort_order        integer NOT NULL DEFAULT 0,
  seo_title         text,
  seo_description   text,
  deleted_at        timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS packages_name_trgm ON packages USING gin (name gin_trgm_ops);

CREATE TABLE IF NOT EXISTS package_items (
  package_id  bigint NOT NULL REFERENCES packages(id) ON DELETE CASCADE,
  service_id  bigint NOT NULL REFERENCES services(id),
  sort_order  integer NOT NULL DEFAULT 0,
  PRIMARY KEY (package_id, service_id)
);
CREATE INDEX IF NOT EXISTS package_items_service_idx ON package_items (service_id);

-- Scheduling & Areas
CREATE TABLE IF NOT EXISTS areas (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text NOT NULL UNIQUE,
  extra_fee   integer CHECK (extra_fee IS NULL OR extra_fee >= 0),
  is_active   boolean NOT NULL DEFAULT true,
  sort_order  integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS slot_templates (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  day_of_week  smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time   time NOT NULL,
  end_time     time NOT NULL CHECK (end_time > start_time),
  capacity     smallint NOT NULL CHECK (capacity >= 0),
  is_active    boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (day_of_week, start_time, end_time)
);

CREATE TABLE IF NOT EXISTS slot_overrides (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  date              date NOT NULL,
  slot_template_id  bigint REFERENCES slot_templates(id) ON DELETE CASCADE,
  is_closed         boolean NOT NULL DEFAULT false,
  capacity          smallint CHECK (capacity IS NULL OR capacity >= 0),
  note              text,
  created_by        bigint REFERENCES users(id),
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS slot_overrides_unique
  ON slot_overrides (date, COALESCE(slot_template_id, 0));

CREATE TABLE IF NOT EXISTS collectors (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  full_name   text NOT NULL,
  phone       text NOT NULL CHECK (phone ~ '^\+923\d{9}$'),
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS booking_counters (
  day       date PRIMARY KEY,
  last_seq  integer NOT NULL DEFAULT 0
);

-- Bookings
CREATE TABLE IF NOT EXISTS bookings (
  id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reference            text NOT NULL UNIQUE,
  status               booking_status NOT NULL DEFAULT 'pending',
  source               booking_source NOT NULL DEFAULT 'web',
  contact_name         text NOT NULL,
  contact_phone        text NOT NULL CHECK (contact_phone ~ '^\+923\d{9}$'),
  contact_email        citext,
  area_id              bigint NOT NULL REFERENCES areas(id),
  address_line         text NOT NULL,
  landmark             text,
  scheduled_date       date NOT NULL,
  slot_template_id     bigint REFERENCES slot_templates(id),
  slot_start           time NOT NULL,
  slot_end             time NOT NULL,
  reschedule_count     smallint NOT NULL DEFAULT 0,
  subtotal             integer NOT NULL CHECK (subtotal >= 0),
  collection_fee       integer NOT NULL DEFAULT 0 CHECK (collection_fee >= 0),
  total                integer NOT NULL CHECK (total >= 0),
  currency             char(3) NOT NULL DEFAULT 'PKR',
  payment_method       text NOT NULL DEFAULT 'pay_at_visit',
  payment_status       text NOT NULL DEFAULT 'unpaid',
  collector_id         bigint REFERENCES collectors(id),
  customer_notes       text,
  cancel_reason        text,
  is_chargeable_cancel boolean NOT NULL DEFAULT false,
  confirmed_at         timestamptz,
  collected_at         timestamptz,
  completed_at         timestamptz,
  cancelled_at         timestamptz,
  consent_at           timestamptz NOT NULL,
  ip_hash              text,
  user_agent           text,
  created_by           bigint REFERENCES users(id),
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bookings_status_created ON bookings (status, created_at);
CREATE INDEX IF NOT EXISTS bookings_date_slot      ON bookings (scheduled_date, slot_template_id);
CREATE INDEX IF NOT EXISTS bookings_phone          ON bookings (contact_phone, created_at DESC);
CREATE INDEX IF NOT EXISTS bookings_collector_date ON bookings (collector_id, scheduled_date);
CREATE INDEX IF NOT EXISTS bookings_area           ON bookings (area_id);
CREATE INDEX IF NOT EXISTS bookings_pending_age    ON bookings (created_at) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS bookings_name_trgm      ON bookings USING gin (contact_name gin_trgm_ops);

CREATE TABLE IF NOT EXISTS booking_patients (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id  bigint NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  position    smallint NOT NULL,
  full_name   text NOT NULL,
  age_years   smallint CHECK (age_years BETWEEN 0 AND 120),
  gender      gender,
  UNIQUE (booking_id, position)
);

CREATE TABLE IF NOT EXISTS booking_items (
  id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id           bigint NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  item_type            item_type NOT NULL,
  service_id           bigint REFERENCES services(id),
  package_id           bigint REFERENCES packages(id),
  name_snapshot        text NOT NULL,
  unit_price           integer NOT NULL CHECK (unit_price >= 0),
  compare_at_snapshot  integer,
  preparation_snapshot text,
  quantity             smallint NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  line_total           integer NOT NULL CHECK (line_total >= 0),
  CHECK ((item_type = 'service' AND service_id IS NOT NULL AND package_id IS NULL)
      OR (item_type = 'package' AND package_id IS NOT NULL AND service_id IS NULL))
);
CREATE INDEX IF NOT EXISTS booking_items_booking_idx ON booking_items (booking_id);
CREATE INDEX IF NOT EXISTS booking_items_service_idx ON booking_items (service_id);
CREATE INDEX IF NOT EXISTS booking_items_package_idx ON booking_items (package_id);

CREATE TABLE IF NOT EXISTS booking_item_patients (
  booking_item_id    bigint NOT NULL REFERENCES booking_items(id) ON DELETE CASCADE,
  booking_patient_id bigint NOT NULL REFERENCES booking_patients(id) ON DELETE CASCADE,
  PRIMARY KEY (booking_item_id, booking_patient_id)
);

CREATE TABLE IF NOT EXISTS booking_status_history (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id   bigint NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  from_status  booking_status,
  to_status    booking_status NOT NULL,
  changed_by   bigint REFERENCES users(id),
  note         text,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS booking_status_history_idx ON booking_status_history (booking_id, created_at);

CREATE TABLE IF NOT EXISTS booking_notes (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id  bigint NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  author_id   bigint NOT NULL REFERENCES users(id),
  body        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS booking_notes_idx ON booking_notes (booking_id, created_at);

CREATE TABLE IF NOT EXISTS booking_files (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id   bigint NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  kind         file_kind NOT NULL DEFAULT 'prescription',
  storage_key  text NOT NULL,
  mime_type    text NOT NULL,
  size_bytes   integer NOT NULL CHECK (size_bytes > 0),
  uploaded_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS booking_files_idx ON booking_files (booking_id);

CREATE TABLE IF NOT EXISTS reports (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id        bigint NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  storage_key       text NOT NULL,
  mime_type         text NOT NULL,
  size_bytes        integer NOT NULL,
  uploaded_by       bigint NOT NULL REFERENCES users(id),
  access_token_hash text,
  token_expires_at  timestamptz,
  first_viewed_at   timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reports_booking_idx ON reports (booking_id);

-- Notifications
CREATE TABLE IF NOT EXISTS notification_templates (
  id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  key                  text NOT NULL,
  channel              notif_channel NOT NULL,
  language             text NOT NULL DEFAULT 'en',
  body                 text NOT NULL,
  provider_template_id text,
  is_active            boolean NOT NULL DEFAULT true,
  triggers_on          booking_status,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (key, channel, language)
);

CREATE TABLE IF NOT EXISTS notifications (
  id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id          bigint REFERENCES bookings(id) ON DELETE SET NULL,
  template_id         bigint REFERENCES notification_templates(id),
  channel             notif_channel NOT NULL,
  recipient           text NOT NULL,
  payload             jsonb NOT NULL,
  status              notif_status NOT NULL DEFAULT 'queued',
  attempts            smallint NOT NULL DEFAULT 0,
  provider_message_id text,
  error               text,
  next_attempt_at     timestamptz NOT NULL DEFAULT now(),
  sent_at             timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_queue ON notifications (status, next_attempt_at) WHERE status IN ('queued','failed');
CREATE INDEX IF NOT EXISTS notifications_booking ON notifications (booking_id);

-- Content
CREATE TABLE IF NOT EXISTS banners (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title            text,
  subtitle         text,
  button_label     text,
  button_url       text,
  desktop_image_id bigint REFERENCES media(id),
  mobile_image_id  bigint REFERENCES media(id),
  desktop_image_url text,
  mobile_image_url  text,
  starts_at        timestamptz,
  ends_at          timestamptz,
  sort_order       integer NOT NULL DEFAULT 0,
  is_active        boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS home_sections (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  key         text NOT NULL UNIQUE,
  title       text,
  subtitle    text,
  config      jsonb NOT NULL DEFAULT '{}',
  sort_order  integer NOT NULL DEFAULT 0,
  is_visible  boolean NOT NULL DEFAULT true,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS content_items (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  group_key   text NOT NULL,
  title       text NOT NULL,
  body        text,
  icon        text,
  image_id    bigint REFERENCES media(id),
  link_url    text,
  sort_order  integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS content_items_group_idx ON content_items (group_key, sort_order);

CREATE TABLE IF NOT EXISTS nav_items (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  location    text NOT NULL DEFAULT 'header',
  label       text NOT NULL,
  url         text NOT NULL,
  parent_id   bigint REFERENCES nav_items(id) ON DELETE CASCADE,
  sort_order  integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true,
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS nav_items_loc_idx ON nav_items (location, sort_order);

CREATE TABLE IF NOT EXISTS testimonials (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  author_name text NOT NULL,
  area_label  text,
  body        text NOT NULL,
  rating      smallint CHECK (rating BETWEEN 1 AND 5),
  reviewed_on date,
  source      text,
  is_approved boolean NOT NULL DEFAULT false,
  sort_order  integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS faqs (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  question    text NOT NULL,
  answer      text NOT NULL,
  group_key   text NOT NULL DEFAULT 'general',
  sort_order  integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pages (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug            text NOT NULL UNIQUE,
  title           text NOT NULL,
  body            text NOT NULL,
  seo_title       text,
  seo_description text,
  is_published    boolean NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL,
  updated_by bigint REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email           citext UNIQUE,
  phone           text,
  consent_at      timestamptz NOT NULL DEFAULT now(),
  unsubscribed_at timestamptz,
  CHECK (email IS NOT NULL OR phone IS NOT NULL)
);

-- updated_at Triggers
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'users','categories','services','packages','areas','slot_templates',
    'collectors','bookings','banners','testimonials','faqs','pages',
    'content_items','home_sections','nav_items','settings','notification_templates'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_updated_at', t);
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()',
      t || '_updated_at', t);
  END LOOP;
END $$;
