-- Fix: consume_booking_reservation function returns text instead of booking_status enum
create or replace function public.consume_booking_reservation(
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
$$;
