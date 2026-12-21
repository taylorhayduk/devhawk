CREATE TABLE messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  message text NOT NULL,
  reply text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
