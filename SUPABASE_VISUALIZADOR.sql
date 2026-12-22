-- ============================================================================
-- VISUALIZADOR DE CHATS — CARGA LIGERA
-- Ejecútalo en Supabase -> SQL Editor ANTES de desplegar el visualizador que
-- lo usa. Solo crea una vista y dos funciones: no modifica ni borra datos.
--
-- Antes, el visualizador descargaba todas las conversaciones completas para
-- pintar la lista y calcular las estadísticas. Con esto:
--   · la lista se carga de la vista chat_sessions_list (sin los mensajes),
--   · el buscador busca en la base de datos (search_chat_sessions),
--   · las estadísticas se calculan aquí y solo viaja el resultado (chat_stats).
--
-- Seguridad: la vista y las funciones se ejecutan con los permisos de quien
-- las llama (security_invoker), así que aplica la misma política RLS de
-- chat_sessions: solo la cuenta del panel ve algo.
-- ============================================================================

-- Conversación siempre como array (por si alguna fila trae otra cosa)
create or replace function public.chat_conversation_array(conv jsonb)
returns jsonb
language sql immutable
as $$ select case when jsonb_typeof(conv) = 'array' then conv else '[]'::jsonb end $$;

-- 1) LISTA LIGERA ------------------------------------------------------------
create or replace view public.chat_sessions_list
with (security_invoker = on) as
select
  s.session_id,
  s.category,
  s.updated_at,
  s.email_status,
  s.email_due_at,
  jsonb_array_length(public.chat_conversation_array(s.conversation)) as message_count,
  -- Último mensaje, recortado: es lo único que enseña la lista
  left(public.chat_conversation_array(s.conversation) -> -1 ->> 'content', 400) as last_content,
  -- Último marcador de agente: 'agente' (sigue derivada) o 'cierre' (resuelta)
  (
    select case when starts_with(e.m ->> 'content', '[AGENTE_CIERRA] ') then 'cierre' else 'agente' end
    from jsonb_array_elements(public.chat_conversation_array(s.conversation)) with ordinality as e(m, i)
    where starts_with(e.m ->> 'content', '[AGENTE_HUMANO] ')
       or starts_with(e.m ->> 'content', '[AGENTE_CIERRA] ')
    order by e.i desc
    limit 1
  ) as last_marker
from public.chat_sessions s;

revoke all on public.chat_sessions_list from anon;
grant select on public.chat_sessions_list to authenticated;

-- 2) BUSCADOR ----------------------------------------------------------------
-- Devuelve los session_id cuyo id o el texto de algún mensaje contiene el término.
create or replace function public.search_chat_sessions(term text)
returns setof text
language sql stable
security invoker
set search_path = public
as $$
  select s.session_id
  from public.chat_sessions s
  where s.session_id ilike '%' || term || '%'
     or exists (
          select 1
          from jsonb_array_elements(public.chat_conversation_array(s.conversation)) as e(m)
          where e.m ->> 'content' ilike '%' || term || '%'
        )
  limit 2000
$$;

revoke all on function public.search_chat_sessions(text) from public, anon;
grant execute on function public.search_chat_sessions(text) to authenticated;

-- 3) ESTADÍSTICAS ------------------------------------------------------------
-- Misma lógica que tenía computeStats en el navegador: horas de Madrid,
-- feedback por texto exacto y derivaciones por etiqueta que contiene HUMANA.
create or replace function public.chat_stats()
returns jsonb
language sql stable
security invoker
set search_path = public
as $$
  with s as (
    select category, public.chat_conversation_array(conversation) as conv
    from public.chat_sessions
  ),
  m as (
    select e.m from s, jsonb_array_elements(s.conv) as e(m)
  ),
  u as (
    select m ->> 'content' as content, m ->> 'timestamp' as ts
    from m
    where m ->> 'role' = 'user'
  ),
  ut as (
    -- Solo fechas ISO válidas; el resto se ignora (como hacía el navegador)
    select (ts::timestamptz at time zone 'Europe/Madrid') as t
    from u
    where ts ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}'
  )
  select jsonb_build_object(
    'totalSessions',     (select count(*) from s),
    'totalMessages',     (select count(*) from m),
    'totalUserMessages', (select count(*) from u),
    'derivaciones',      (select count(*) from s where upper(coalesce(category, '')) like '%HUMANA%'),
    'categories',        (select coalesce(jsonb_object_agg(cat, n), '{}'::jsonb)
                            from (select coalesce(nullif(category, ''), 'SIN_ETIQUETA') as cat, count(*) as n from s group by 1) c),
    'feedbackYes',       (select count(*) from u where content = 'Sí, gracias'),
    'feedbackNo',        (select count(*) from u where content = 'No, necesito más ayuda'),
    'byWeekday',         (select coalesce(jsonb_object_agg(d, n), '{}'::jsonb)
                            from (select extract(isodow from t)::int as d, count(*) as n from ut group by 1) x),
    'byHour',            (select coalesce(jsonb_object_agg(h, n), '{}'::jsonb)
                            from (select extract(hour from t)::int as h, count(*) as n from ut group by 1) x),
    'byMonth',           (select coalesce(jsonb_object_agg(mo, n), '{}'::jsonb)
                            from (select extract(month from t)::int as mo, count(*) as n from ut group by 1) x)
  )
$$;

revoke all on function public.chat_stats() from public, anon;
grant execute on function public.chat_stats() to authenticated;
