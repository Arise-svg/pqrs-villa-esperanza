-- Caso 3: PQRS Villa Esperanza
-- Migracion 07: Proteccion contra respuestas duplicadas.
-- Una PQRS solamente admite una respuesta de fondo.

BEGIN;

SET LOCAL lock_timeout = '5s';

ALTER TABLE public.respuestas
    ADD CONSTRAINT respuestas_radicado_unique
    UNIQUE (radicado);

COMMIT;
