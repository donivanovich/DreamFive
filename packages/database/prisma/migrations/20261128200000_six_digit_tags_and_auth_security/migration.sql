-- 1. Seguridad de autenticación: bloqueo temporal tras intentos fallidos y contador de intentos OTP
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "failed_login_attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "locked_until" TIMESTAMP(3);

ALTER TABLE "email_verification_codes"
  ADD COLUMN IF NOT EXISTS "failed_attempts" INTEGER NOT NULL DEFAULT 0;

-- 2. Migración segura de etiquetas de usuario heredadas (#D5-XXXX u otras) a formato único #XXXXXX (6 dígitos)
--    No modifica users.id ni afecta a ligas, franquicias, plantillas ni membresías existentes.
DO $$
DECLARE
  rec RECORD;
  candidate TEXT;
  hash_bytes BYTEA;
  seed_hash BIGINT;
  offset_step INT;
BEGIN
  FOR rec IN
    SELECT id, user_id, tag
    FROM "user_profiles"
    WHERE tag !~ '^#[0-9]{6}$'
    ORDER BY created_at ASC, id ASC
  LOOP
    hash_bytes := decode(md5(rec.user_id || ':' || rec.tag), 'hex');
    seed_hash := (
      (get_byte(hash_bytes, 0)::bigint * 16777216) +
      (get_byte(hash_bytes, 1)::bigint * 65536) +
      (get_byte(hash_bytes, 2)::bigint * 256) +
      get_byte(hash_bytes, 3)::bigint
    );
    offset_step := 0;
    LOOP
      candidate := '#' || lpad(((seed_hash + offset_step) % 1000000)::text, 6, '0');
      IF NOT EXISTS (SELECT 1 FROM "user_profiles" WHERE tag = candidate) THEN
        UPDATE "user_profiles"
        SET tag = candidate
        WHERE id = rec.id;
        EXIT;
      END IF;
      offset_step := offset_step + 1;
      IF offset_step >= 1000000 THEN
        RAISE EXCEPTION 'No quedan etiquetas numéricas de 6 dígitos disponibles.';
      END IF;
    END LOOP;
  END LOOP;

  -- Sincronizar la etiqueta mostrada en invitaciones existentes con la nueva etiqueta del destinatario
  UPDATE "league_invitations" li
  SET invited_tag = up.tag
  FROM "user_profiles" up
  WHERE li.invited_user_id = up.user_id
    AND li.invited_tag !~ '^#[0-9]{6}$';
END $$;
