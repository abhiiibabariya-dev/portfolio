import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';

const FIX_SQL = `create or replace function public.consume_booking_reservation(
  p_token_hash text,
  p_meeting_type_id uuid,
  p_visitor_name text,
  p_visitor_email text,
  p_visitor_company text,
  p_visitor_role text,
  p_visitor_phone text,
  p_visitor_linkedin text,
  p_meeting_purpose text,
  p_additional_message text,
  p_visitor_timezone text,
  p_duration_minutes integer,
  p_approval_mode public.approval_mode,
  p_reschedule_token_hash text,
  p_cancel_token_hash text
) returns public.meeting_bookings language plpgsql security definer set search_path = public as $$
declare r public.booking_reservations; b public.meeting_bookings;
begin
  perform pg_advisory_xact_lock(hashtextextended('portfolio-booking', 0));
  delete from public.booking_reservations where expires_at <= now();
  select * into r from public.booking_reservations where reservation_token_hash = p_token_hash for update;
  if r.id is null or r.expires_at <= now() or r.meeting_type_id <> p_meeting_type_id then raise exception 'RESERVATION_EXPIRED'; end if;
  insert into public.meeting_bookings(meeting_type_id, visitor_name, visitor_email, visitor_company, visitor_role, visitor_phone, visitor_linkedin, meeting_purpose, additional_message, start_time_utc, end_time_utc, buffered_start_utc, buffered_end_utc, visitor_timezone, meeting_timezone, duration_minutes, status, approval_mode, reschedule_token_hash, reschedule_token_expires_at, cancel_token_hash, cancel_token_expires_at)
  values (p_meeting_type_id, p_visitor_name, lower(p_visitor_email), p_visitor_company, p_visitor_role, p_visitor_phone, p_visitor_linkedin, p_meeting_purpose, p_additional_message, r.starts_at, r.ends_at, r.buffered_start_utc, r.buffered_end_utc, p_visitor_timezone, p_visitor_timezone, p_duration_minutes, case when p_approval_mode = 'AUTO_CONFIRM' then 'CONFIRMED' else 'PENDING' end::public.booking_status, p_approval_mode, p_reschedule_token_hash, now() + interval '30 days', p_cancel_token_hash, now() + interval '30 days') returning * into b;
  delete from public.booking_reservations where id = r.id;
  return b;
exception when exclusion_violation then raise exception 'SLOT_UNAVAILABLE';
end;
$$;`;

// Also insert availability rules if missing
const INSERT_RULES_SQL = `insert into public.availability_rules(weekday, start_local, end_local, timezone, slot_interval_minutes, buffer_before_minutes, buffer_after_minutes)
select weekday, '10:00'::time, '19:00'::time, 'Asia/Kolkata', 30, 15, 15 from generate_series(1, 5) as weekday
where not exists (select 1 from public.availability_rules);`;

const INSERT_MEETING_TYPES_SQL = `insert into public.meeting_types(slug, name, description, duration_minutes, min_duration_minutes, max_duration_minutes, approval_mode, video_mode, active, sort_order)
select * from (values
  ('job-interview', 'Job Interview', 'Professional interview for cybersecurity, DFIR, SOC, incident response, or security engineering roles.', 45, 45, 45, 'AUTO_CONFIRM', 'GOOGLE_MEET', true, 1),
  ('recruiter-discussion', 'Recruiter Discussion', 'Discuss roles, hiring requirements, and professional background.', 30, 30, 30, 'AUTO_CONFIRM', 'GOOGLE_MEET', true, 2),
  ('technical-interview', 'Technical Interview', 'Technical conversation on DFIR, incident response, SOC, SIEM engineering, and threat detection.', 60, 60, 60, 'MANUAL_APPROVAL', 'GOOGLE_MEET', true, 3),
  ('cybersecurity-consultation', 'Cybersecurity Consultation', 'Professional discussion about cybersecurity operations, automation, or security architecture.', 60, 60, 60, 'MANUAL_APPROVAL', 'GOOGLE_MEET', true, 4),
  ('quick-introduction', 'Quick Introduction', 'A concise introductory conversation.', 15, 15, 15, 'AUTO_CONFIRM', 'GOOGLE_MEET', true, 5),
  ('custom-meeting', 'Custom Meeting', 'For another professional discussion with a selectable duration.', 30, 15, 90, 'MANUAL_APPROVAL', 'MANUAL', true, 6)
) as v(slug, name, description, duration_minutes, min_duration_minutes, max_duration_minutes, approval_mode, video_mode, active, sort_order)
where not exists (select 1 from public.meeting_types where slug = v.slug);`;

Deno.serve(async request => {
  const origin = request.headers.get('origin');
  if (request.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        'Access-Control-Allow-Origin': origin ?? '*',
        'Access-Control-Allow-Headers': 'content-type, authorization',
        'Access-Control-Allow-Methods': 'POST, OPTIONS'
      }
    });
  }
  if (request.method !== 'POST') {
    return new Response('Method not allowed', {
      status: 405,
      headers: { 'Access-Control-Allow-Origin': origin ?? '*' }
    });
  }

  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    // Fix the consume_booking_reservation function
    const { error: fixError } = await db.rpc('pg_exec', { sql: FIX_SQL });
    if (fixError) throw fixError;

    // Insert availability rules
    const { error: rulesError } = await db.rpc('pg_exec', { sql: INSERT_RULES_SQL });
    if (rulesError) throw rulesError;

    // Seed meeting types
    const { error: typesError } = await db.rpc('pg_exec', { sql: INSERT_MEETING_TYPES_SQL });
    if (typesError) throw typesError;

    return new Response(JSON.stringify({ success: true, message: 'Database fixed successfully' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': origin ?? '*' }
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'FIX_FAILED' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': origin ?? '*' }
    });
  }
});
