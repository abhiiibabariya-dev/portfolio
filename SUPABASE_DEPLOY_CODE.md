# Edge Function Deployment Code — portfolio-backend

None of the 10 Edge Functions exist yet in your `portfolio-backend` project. You need to create each one in the Supabase dashboard → Edge Functions → New function, then paste the code below.

## Order of creation (dependencies matter)

Create `_shared` files first, then the functions that import them.

---

## File 1: `supabase/functions/_shared/http.ts`

```ts
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';

const allowedOrigins = (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map(value => value.trim()).filter(Boolean);

export const corsHeadersFor = (origin: string | null) => {
  const originHeader = origin && allowedOrigins.includes(origin) ? origin : (allowedOrigins[0] ?? '');
  return {
    'Access-Control-Allow-Origin': originHeader,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-honeypot, x-reminder-secret',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };
};

export const json = (body: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(body), { status, headers: corsHeadersFor(origin) });

export const options = (request: Request) => {
  if (request.method !== 'OPTIONS') return null;
  return new Response('ok', { headers: corsHeadersFor(request.headers.get('origin')) });
};
export const adminClient = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
export const publicClient = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
export const clean = (value: unknown, max: number) => String(value ?? '').replace(/[<>]/g, '').trim().slice(0, max);
export const validEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export const tokenHash = async (token: string) => {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('');
};
export const randomToken = () => `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll('-', '');
```

---

## File 2: `supabase/functions/_shared/security.ts`

```ts
import { adminClient, clean, tokenHash } from './http.ts';

const clientIp = (request: Request) => request.headers.get('cf-connecting-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';

export const ensureOrigin = (request: Request) => {
  const origin = request.headers.get('origin');
  const allowed = (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map(value => value.trim()).filter(Boolean);
  return !origin || allowed.length === 0 || allowed.includes(origin);
};

export const ensureRateLimit = async (request: Request, action: string, limit: number, windowMinutes = 60) => {
  const salt = Deno.env.get('RATE_LIMIT_SALT');
  if (!salt) throw new Error('Server rate limiting is not configured.');
  const fingerprint = await tokenHash(`${salt}:${clientIp(request)}:${action}`);
  const now = new Date();
  const windowStart = new Date(Math.floor(now.getTime() / (windowMinutes * 60_000)) * windowMinutes * 60_000).toISOString();
  const db = adminClient();
  const { data, error } = await db.from('rate_limits').select('attempts').eq('key_hash', fingerprint).eq('action', action).eq('window_started_at', windowStart).maybeSingle();
  if (error) throw error;
  const attempts = (data?.attempts ?? 0) + 1;
  if (attempts > limit) throw new Error('RATE_LIMITED');
  const { error: writeError } = await db.from('rate_limits').upsert({ key_hash: fingerprint, action, window_started_at: windowStart, attempts }, { onConflict: 'key_hash,action,window_started_at' });
  if (writeError) throw writeError;
};

export const rejectBot = (value: unknown) => clean(value, 200).length > 0;

export const requireAdmin = async (request: Request) => {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) throw new Error('UNAUTHORIZED');
  const db = adminClient();
  const { data: authData, error: authError } = await db.auth.getUser(token);
  if (authError || !authData.user) throw new Error('UNAUTHORIZED');
  const { data: profile, error: profileError } = await db.from('profiles').select('id,is_admin').eq('id', authData.user.id).maybeSingle();
  if (profileError || !profile?.is_admin) throw new Error('FORBIDDEN');
  return authData.user;
};
```

---

## File 3: `supabase/functions/_shared/calendar.ts`

```ts
type CalendarBooking = {
  bookingReference: string;
  visitorName: string;
  visitorEmail: string;
  visitorCompany: string;
  visitorRole: string;
  meetingType: string;
  startTimeUtc: string;
  endTimeUtc: string;
  timezone: string;
  notes: string;
  googleCalendarEventId?: string | null;
};

const accessToken = async () => {
  const clientId = Deno.env.get('GOOGLE_CLIENT_ID');
  const clientSecret = Deno.env.get('GOOGLE_CLIENT_SECRET');
  const refreshToken = Deno.env.get('GOOGLE_REFRESH_TOKEN');
  if (!clientId || !clientSecret || !refreshToken) return null;
  const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token' }) });
  if (!response.ok) throw new Error(`Google authentication failed: ${await response.text()}`);
  return (await response.json() as { access_token: string }).access_token;
};

const calendarBase = () => `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(Deno.env.get('GOOGLE_CALENDAR_ID') ?? 'primary')}`;

export const getBusyIntervals = async (startsAt: string, endsAt: string) => {
  const token = await accessToken();
  if (!token) return [] as { start: string; end: string }[];
  const response = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ timeMin: startsAt, timeMax: endsAt, items: [{ id: Deno.env.get('GOOGLE_CALENDAR_ID') ?? 'primary' }] }) });
  if (!response.ok) throw new Error(`Google availability check failed: ${await response.text()}`);
  const data = await response.json() as { calendars: Record<string, { busy: { start: string; end: string }[] }> };
  return Object.values(data.calendars)[0]?.busy ?? [];
};

export const createOrUpdateCalendarEvent = async (booking: CalendarBooking) => {
  const token = await accessToken();
  if (!token) return { eventId: null, meetingLink: null };
  const body = {
    summary: `Recruiter Interview – ${booking.visitorCompany}`,
    description: `Candidate: Abhishek Babariya\nMeeting Type: ${booking.meetingType}\nRecruiter: ${booking.visitorName}\nCompany: ${booking.visitorCompany}\nEmail: ${booking.visitorEmail}\nRole: ${booking.visitorRole}\nNotes: ${booking.notes}`,
    start: { dateTime: booking.startTimeUtc, timeZone: booking.timezone },
    end: { dateTime: booking.endTimeUtc, timeZone: booking.timezone },
    attendees: [{ email: booking.visitorEmail, displayName: booking.visitorName }],
    conferenceData: { createRequest: { requestId: booking.bookingReference, conferenceSolutionKey: { type: 'hangoutsMeet' } } },
  };
  const url = booking.googleCalendarEventId ? `${calendarBase()}/events/${encodeURIComponent(booking.googleCalendarEventId)}?conferenceDataVersion=1&sendUpdates=all` : `${calendarBase()}/events?conferenceDataVersion=1&sendUpdates=all`;
  const response = await fetch(url, { method: booking.googleCalendarEventId ? 'PUT' : 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`Google Calendar event creation failed: ${await response.text()}`);
  const event = await response.json() as { id: string; hangoutLink?: string };
  return { eventId: event.id, meetingLink: event.hangoutLink ?? null };
};

export const cancelCalendarEvent = async (eventId?: string | null) => {
  if (!eventId) return;
  const token = await accessToken();
  if (!token) return;
  const response = await fetch(`${calendarBase()}/events/${encodeURIComponent(eventId)}?sendUpdates=all`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok && response.status !== 410) throw new Error(`Google Calendar event cancellation failed: ${await response.text()}`);
};
```

---

## File 4: `supabase/functions/_shared/email.ts`

```ts
type MeetingEmail = {
  visitorName: string;
  visitorEmail: string;
  visitorCompany: string;
  meetingType: string;
  startTimeUtc: string;
  endTimeUtc: string;
  timezone: string;
  meetingLink?: string | null;
  bookingReference: string;
  rescheduleUrl?: string;
  cancelUrl?: string;
};

const ownerEmail = () => Deno.env.get('OWNER_EMAIL')!;
const from = () => Deno.env.get('EMAIL_FROM')!;
const escapeHtml = (value: string) => value.replace(/[&<>'"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]!);

const shell = (title: string, content: string) => `<!doctype html><html><body style="margin:0;background:#0a0a0b;color:#f0efea;font-family:ui-monospace,SFMono-Regular,Menlo,monospace"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="padding:28px"><table role="presentation" width="100%" style="max-width:640px;margin:auto;background:#0f0f10;border:1px solid #2a2a30"><tr><td style="padding:28px"><div style="color:#c8a96b;font-size:12px;letter-spacing:2px">ABHI_SEC // SYSTEM MESSAGE</div><h1 style="font-size:24px;margin:20px 0;color:#f0efea">${title}</h1>${content}<hr style="border:0;border-top:1px solid #2a2a30;margin:24px 0"><p style="color:#8a8a96;font-size:12px;line-height:1.6;margin:0">Abhishek Babariya · Cybersecurity Professional<br>DFIR · Incident Response · Security Operations</p></td></tr></table></td></tr></table></body></html>`;

const local = (dateTime: string, timezone: string) => new Intl.DateTimeFormat('en-IN', { timeZone: timezone, dateStyle: 'full', timeStyle: 'short' }).format(new Date(dateTime));

export const sendEmail = async (to: string, subject: string, html: string, attachments?: { filename: string; content: string }[]) => {
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key) throw new Error('Email delivery is not configured.');
  const response = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: from(), to: [to], subject, html, attachments }) });
  if (!response.ok) throw new Error(`Email delivery failed: ${await response.text()}`);
  return response.json();
};

export const sendContactEmails = async (contact: { name: string; email: string; company: string; subject: string; message: string; isPriority: boolean }) => {
  const priority = contact.isPriority ? 'PRIORITY RECRUITER INQUIRY' : 'NEW PORTFOLIO INQUIRY';
  await Promise.all([
    sendEmail(ownerEmail(), `${priority}: ${contact.subject}`, shell(priority, `<p><strong>From:</strong> ${escapeHtml(contact.name)} (${escapeHtml(contact.email)})</p><p><strong>Company:</strong> ${escapeHtml(contact.company)}</p><p><strong>Subject:</strong> ${escapeHtml(contact.subject)}</p><pre style="white-space:pre-wrap;color:#c8c8d0">${escapeHtml(contact.message)}</pre>`)),
    sendEmail(contact.email, 'Your message has been received', shell('MESSAGE RECEIVED', `<p>Hello ${escapeHtml(contact.name)},</p><p>Your message has been securely delivered. Abhishek will review it and respond through the appropriate channel.</p><p style="color:#c8a96b">STATUS: TRANSMISSION RECEIVED</p>`)),
  ]);
};

export const icsAttachment = (meeting: MeetingEmail) => {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const dt = (value: string) => new Date(value).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ABHI_SEC//Meeting//EN', 'METHOD:REQUEST', 'BEGIN:VEVENT', `UID:${meeting.bookingReference}@abhi-sec`, `DTSTAMP:${stamp}`, `DTSTART:${dt(meeting.startTimeUtc)}`, `DTEND:${dt(meeting.endTimeUtc)}`, `SUMMARY:Recruiter Interview – ${meeting.visitorCompany}`, `DESCRIPTION:Meeting Type: ${meeting.meetingType}\\nRecruiter: ${meeting.visitorName}\\n${meeting.meetingLink ? `Join: ${meeting.meetingLink}` : ''}`, `ATTENDEE;CN=${meeting.visitorName}:MAILTO:${meeting.visitorEmail}`, 'END:VEVENT', 'END:VCALENDAR'];
  return { filename: 'abhi-sec-meeting.ics', content: btoa(lines.join('\r\n')) };
};

export const sendBookingReceived = (meeting: MeetingEmail) => sendEmail(meeting.visitorEmail, 'Meeting Request Received', shell('MEETING REQUEST RECEIVED', `<p>Hello ${escapeHtml(meeting.visitorName)},</p><p>Your request is recorded and is awaiting confirmation.</p><p><strong>Type:</strong> ${escapeHtml(meeting.meetingType)}<br><strong>Time:</strong> ${local(meeting.startTimeUtc, meeting.timezone)} (${escapeHtml(meeting.timezone)})</p><p style="color:#c8a96b">STATUS: PENDING CONFIRMATION</p>`));

export const sendBookingConfirmed = (meeting: MeetingEmail) => sendEmail(meeting.visitorEmail, 'Interview Confirmed – Abhishek Babariya', shell('MEETING CONFIRMED', `<p>Hello ${escapeHtml(meeting.visitorName)},</p><p>Your meeting is confirmed.</p><p><strong>Type:</strong> ${escapeHtml(meeting.meetingType)}<br><strong>Date & time:</strong> ${local(meeting.startTimeUtc, meeting.timezone)}<br><strong>Reference:</strong> ${meeting.bookingReference}</p>${meeting.meetingLink ? `<p><a style="display:inline-block;background:#c8a96b;color:#0a0a0b;padding:12px 16px;text-decoration:none" href="${escapeHtml(meeting.meetingLink)}">JOIN MEETING</a></p>` : ''}${meeting.rescheduleUrl ? `<p><a href="${escapeHtml(meeting.rescheduleUrl)}">RESCHEDULE MEETING</a> · <a href="${escapeHtml(meeting.cancelUrl ?? '')}">CANCEL MEETING</a></p>` : ''}`), [icsAttachment(meeting)]);

export const sendOwnerBookingNotice = (meeting: MeetingEmail, status: string) => sendEmail(ownerEmail(), `NEW RECRUITER MEETING ${status}`, shell(`MEETING ${status}`, `<p><strong>Recruiter:</strong> ${escapeHtml(meeting.visitorName)}<br><strong>Company:</strong> ${escapeHtml(meeting.visitorCompany)}<br><strong>Email:</strong> ${escapeHtml(meeting.visitorEmail)}<br><strong>Type:</strong> ${escapeHtml(meeting.meetingType)}<br><strong>Time:</strong> ${local(meeting.startTimeUtc, meeting.timezone)}</p>`));
```

---

## File 5: `supabase/functions/submit-contact/index.ts`

```ts
import { clean, json, options, adminClient, validEmail } from '../_shared/http.ts';
import { ensureOrigin, ensureRateLimit, rejectBot } from '../_shared/security.ts';
import { sendContactEmails } from '../_shared/email.ts';

Deno.serve(async request => {
  const origin = request.headers.get('origin');
  const preflight = options(request);
  if (preflight) return preflight;
  if (request.method !== 'POST' || !ensureOrigin(request)) return json({ error: 'FORBIDDEN' }, 403, origin);
  try {
    await ensureRateLimit(request, 'contact', 5);
    const body = await request.json();
    if (rejectBot(body.website)) return json({ id: crypto.randomUUID() }, 200, origin);
    const contact = { name: clean(body.name, 120), email: clean(body.email, 320).toLowerCase(), company: clean(body.company, 160), subject: clean(body.subject, 160), message: clean(body.message, 5000) };
    if (contact.name.length < 2 || !validEmail(contact.email) || contact.company.length < 2 || contact.subject.length < 2 || contact.message.length < 10) return json({ error: 'INVALID_PAYLOAD' }, 400, origin);
    const isPriority = ['Job Opportunity', 'Interview Invitation'].includes(contact.subject);
    const db = adminClient();
    const { data, error } = await db.from('contact_messages').insert({ ...contact, is_priority: isPriority }).select('id').single();
    if (error) throw error;
    await db.from('audit_logs').insert({ action: 'CONTACT_CREATED', target_type: 'contact_message', target_id: data.id, metadata: { priority: isPriority } });
    await sendContactEmails({ ...contact, isPriority });
    return json({ id: data.id }, 200, origin);
  } catch (error) {
    console.error(error);
    return json({ error: error instanceof Error ? error.message : 'CONTACT_FAILED' }, 400, origin);
  }
});
```

---

## File 6: `supabase/functions/get-availability/index.ts`

```ts
import { adminClient, clean, json, options } from '../_shared/http.ts';
import { ensureOrigin, ensureRateLimit } from '../_shared/security.ts';
import { getBusyIntervals } from '../_shared/calendar.ts';

const overlaps = (aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) => aStart < bEnd && aEnd > bStart;
const dateInTimezone = (date: string, time: string, timezone: string) => {
  const reference = new Date(`${date}T${time}:00Z`);
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(reference).reduce<Record<string, string>>((result, part) => ({ ...result, [part.type]: part.value }), {});
  const utcGuess = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
  const desired = Date.parse(`${date}T${time}:00Z`);
  return new Date(utcGuess + (desired - utcGuess));
};

Deno.serve(async request => {
  const origin = request.headers.get('origin');
  const preflight = options(request);
  if (preflight) return preflight;
  if (request.method !== 'POST' || !ensureOrigin(request)) return json({ error: 'FORBIDDEN' }, 403, origin);
  try {
    await ensureRateLimit(request, 'availability', 60, 60);
    const body = await request.json();
    const db = adminClient();
    if (body.action === 'meeting-types') {
      const { data, error } = await db.from('meeting_types').select('*').eq('active', true).order('sort_order');
      if (error) throw error;
      return json({ meetingTypes: data.map(type => ({ id: type.id, slug: type.slug, name: type.name, description: type.description, durationMinutes: type.duration_minutes, minDurationMinutes: type.min_duration_minutes, maxDurationMinutes: type.max_duration_minutes, approvalMode: type.approval_mode, videoMode: type.video_mode })), origin });
    }
    const date = clean(body.date, 10);
    const meetingTypeId = clean(body.meetingTypeId, 64);
    const duration = Number(body.durationMinutes);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !meetingTypeId || !Number.isInteger(duration)) return json({ error: 'INVALID_PAYLOAD' }, 400, origin);
    const { data: type, error: typeError } = await db.from('meeting_types').select('*').eq('id', meetingTypeId).eq('active', true).single();
    if (typeError || !type || duration < type.min_duration_minutes || duration > type.max_duration_minutes || (type.min_duration_minutes === type.max_duration_minutes && duration !== type.duration_minutes)) return json({ error: 'INVALID_MEETING_TYPE' }, 400, origin);
    const meetingTimezone = 'Asia/Kolkata';
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    const { data: rules, error: ruleError } = await db.from('availability_rules').select('*').eq('weekday', weekday).eq('active', true);
    if (ruleError) throw ruleError;
    const dayStart = new Date(`${date}T00:00:00.000Z`);
    const dayEnd = new Date(`${date}T23:59:59.999Z`);
    const [{ data: bookings }, { data: reservations }, { data: overrides }] = await Promise.all([
      db.from('meeting_bookings').select('buffered_start_utc,buffered_end_utc').in('status', ['PENDING', 'CONFIRMED', 'RESCHEDULED']).lt('buffered_start_utc', dayEnd.toISOString()).gt('buffered_end_utc', dayStart.toISOString()),
      db.from('booking_reservations').select('buffered_start_utc,buffered_end_utc').gt('expires_at', new Date().toISOString()).lt('buffered_start_utc', dayEnd.toISOString()).gt('buffered_end_utc', dayStart.toISOString()),
      db.from('availability_overrides').select('starts_at,ends_at,kind').lt('starts_at', dayEnd.toISOString()).gt('ends_at', dayStart.toISOString()),
    ]);
    const busy = await getBusyIntervals(dayStart.toISOString(), new Date(dayEnd.getTime() + 24 * 60 * 60 * 1000).toISOString());
    const blocked = [...(bookings ?? []).map(item => ({ start: item.buffered_start_utc, end: item.buffered_end_utc })), ...(reservations ?? []).map(item => ({ start: item.buffered_start_utc, end: item.buffered_end_utc })), ...(overrides ?? []).filter(item => item.kind !== 'CUSTOM').map(item => ({ start: item.starts_at, end: item.ends_at })), ...busy];
    const slots: { startTimeUtc: string; endTimeUtc: string; available: boolean }[] = [];
    for (const rule of rules ?? []) {
      const ruleStart = dateInTimezone(date, rule.start_local, meetingTimezone);
      const ruleEnd = dateInTimezone(date, rule.end_local, meetingTimezone);
      for (let start = new Date(ruleStart); start.getTime() + duration * 60_000 <= ruleEnd.getTime(); start = new Date(start.getTime() + rule.slot_interval_minutes * 60_000)) {
        const end = new Date(start.getTime() + duration * 60_000);
        const bufferedStart = new Date(start.getTime() - rule.buffer_before_minutes * 60_000);
        const bufferedEnd = new Date(end.getTime() + rule.buffer_after_minutes * 60_000);
        const available = start > new Date() && !blocked.some(item => overlaps(bufferedStart, bufferedEnd, new Date(item.start), new Date(item.end)));
        slots.push({ startTimeUtc: start.toISOString(), endTimeUtc: end.toISOString(), available });
      }
    }
    return json({ slots, meetingTimezone }, 200, origin);
  } catch (error) {
    console.error(error);
    return json({ error: error instanceof Error ? error.message : 'AVAILABILITY_FAILED' }, 400, origin);
  }
});
```

---

## File 7: `supabase/functions/reserve-slot/index.ts`

```ts
import { adminClient, clean, json, options, randomToken, tokenHash } from '../_shared/http.ts';
import { ensureOrigin, ensureRateLimit } from '../_shared/security.ts';

Deno.serve(async request => {
  const origin = request.headers.get('origin');
  const preflight = options(request);
  if (preflight) return preflight;
  if (request.method !== 'POST' || !ensureOrigin(request)) return json({ error: 'FORBIDDEN' }, 403, origin);
  try {
    await ensureRateLimit(request, 'reserve-slot', 20, 60);
    const body = await request.json();
    const start = new Date(clean(body.startTimeUtc, 40));
    const end = new Date(clean(body.endTimeUtc, 40));
    const meetingTypeId = clean(body.meetingTypeId, 64);
    const visitorTimezone = clean(body.visitorTimezone, 100);
    if (!meetingTypeId || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start <= new Date() || end <= start) return json({ error: 'INVALID_SLOT' }, 400, origin);
    const db = adminClient();
    const { data: type, error: typeError } = await db.from('meeting_types').select('id,duration_minutes,min_duration_minutes,max_duration_minutes').eq('id', meetingTypeId).eq('active', true).single();
    const requestedDuration = Math.round((end.getTime() - start.getTime()) / 60_000);
    if (typeError || !type || requestedDuration < type.min_duration_minutes || requestedDuration > type.max_duration_minutes || (type.min_duration_minutes === type.max_duration_minutes && requestedDuration !== type.duration_minutes)) return json({ error: 'INVALID_MEETING_TYPE' }, 400, origin);
    const { data: rules, error: rulesError } = await db.from('availability_rules').select('buffer_before_minutes,buffer_after_minutes').eq('active', true).limit(1);
    if (rulesError || !rules?.[0]) throw new Error('Availability rules are not configured.');
    const token = randomToken();
    const expiresAt = new Date(Date.now() + 5 * 60_000);
    const { error } = await db.rpc('reserve_booking_slot', {
      p_token_hash: await tokenHash(token), p_meeting_type_id: type.id, p_starts_at: start.toISOString(), p_ends_at: end.toISOString(), p_buffered_start: new Date(start.getTime() - rules[0].buffer_before_minutes * 60_000).toISOString(), p_buffered_end: new Date(end.getTime() + rules[0].buffer_after_minutes * 60_000).toISOString(), p_visitor_timezone: visitorTimezone, p_expires_at: expiresAt.toISOString(),
    });
    if (error) throw new Error(error.message.includes('SLOT_UNAVAILABLE') ? 'SLOT_UNAVAILABLE' : error.message);
    return json({ reservationToken: token, expiresAt: expiresAt.toISOString() }, 200, origin);
  } catch (error) {
    console.error(error);
    return json({ error: error instanceof Error ? error.message : 'RESERVATION_FAILED' }, 400, origin);
  }
});
```

---

## File 8: `supabase/functions/create-booking/index.ts`

```ts
import { adminClient, clean, json, options, randomToken, tokenHash, validEmail } from '../_shared/http.ts';
import { ensureOrigin, ensureRateLimit, rejectBot } from '../_shared/security.ts';
import { sendBookingConfirmed, sendBookingReceived, sendOwnerBookingNotice } from '../_shared/email.ts';
import { createOrUpdateCalendarEvent } from '../_shared/calendar.ts';

Deno.serve(async request => {
  const origin = request.headers.get('origin');
  const preflight = options(request);
  if (preflight) return preflight;
  if (request.method !== 'POST' || !ensureOrigin(request)) return json({ error: 'FORBIDDEN' }, 403, origin);
  try {
    await ensureRateLimit(request, 'create-booking', 5);
    const body = await request.json();
    if (rejectBot(body.website)) return json({ bookingReference: `AB-${crypto.randomUUID().slice(0, 10).toUpperCase()}`, status: 'PENDING' }, 200, origin);
    const payload = { reservationToken: clean(body.reservationToken, 128), meetingTypeId: clean(body.meetingTypeId, 64), visitorName: clean(body.visitorName, 120), visitorEmail: clean(body.visitorEmail, 320).toLowerCase(), visitorCompany: clean(body.visitorCompany, 160), visitorRole: clean(body.visitorRole, 160), visitorPhone: clean(body.visitorPhone, 40), visitorLinkedin: clean(body.visitorLinkedin, 256), meetingPurpose: clean(body.meetingPurpose, 160), additionalMessage: clean(body.additionalMessage, 5000), visitorTimezone: clean(body.visitorTimezone, 100), durationMinutes: Number(body.durationMinutes) };
    if (!payload.reservationToken || payload.visitorName.length < 2 || !validEmail(payload.visitorEmail) || payload.meetingPurpose.length < 2 || Number.isNaN(payload.durationMinutes)) return json({ error: 'INVALID_PAYLOAD' }, 400, origin);
    const db = adminClient();
    const { data: type, error: typeError } = await db.from('meeting_types').select('id,name,approval_mode,video_mode,duration_minutes,min_duration_minutes,max_duration_minutes').eq('id', payload.meetingTypeId).eq('active', true).single();
    if (typeError || !type || payload.durationMinutes < type.min_duration_minutes || payload.durationMinutes > type.max_duration_minutes || (type.min_duration_minutes === type.max_duration_minutes && payload.durationMinutes !== type.duration_minutes)) return json({ error: 'INVALID_MEETING_TYPE' }, 400, origin);
    const rescheduleToken = randomToken();
    const cancelToken = randomToken();
    const { data: booking, error: consumeError } = await db.rpc('consume_booking_reservation', { p_token_hash: await tokenHash(payload.reservationToken), p_meeting_type_id: type.id, p_visitor_name: payload.visitorName, p_visitor_email: payload.visitorEmail, p_visitor_company: payload.visitorCompany, p_visitor_role: payload.visitorRole, p_visitor_phone: payload.visitorPhone, p_visitor_linkedin: payload.visitorLinkedin, p_meeting_purpose: payload.meetingPurpose, p_additional_message: payload.additionalMessage, p_visitor_timezone: payload.visitorTimezone, p_duration_minutes: payload.durationMinutes, p_approval_mode: type.approval_mode, p_reschedule_token_hash: await tokenHash(rescheduleToken), p_cancel_token_hash: await tokenHash(cancelToken) });
    if (consumeError) throw new Error(consumeError.message.includes('RESERVATION_EXPIRED') ? 'RESERVATION_EXPIRED' : consumeError.message.includes('SLOT_UNAVAILABLE') ? 'SLOT_UNAVAILABLE' : consumeError.message);
    const emailData = { visitorName: booking.visitor_name, visitorEmail: booking.visitor_email, visitorCompany: booking.visitor_company, meetingType: type.name, startTimeUtc: booking.start_time_utc, endTimeUtc: booking.end_time_utc, timezone: booking.visitor_timezone, bookingReference: booking.booking_reference, rescheduleUrl: `${origin}/#/reschedule/${rescheduleToken}`, cancelUrl: `${origin}/#/cancel/${cancelToken}` };
    if (booking.status === 'CONFIRMED') {
      const gcal = await createOrUpdateCalendarEvent({ ...emailData, visitorRole: booking.visitor_role, notes: booking.additional_message });
      if (gcal.eventId) await db.from('meeting_bookings').update({ google_calendar_event_id: gcal.eventId, google_meet_link: gcal.meetingLink }).eq('id', booking.id);
      await sendBookingConfirmed({ ...emailData, meetingLink: gcal.meetingLink });
      await sendOwnerBookingNotice(emailData, 'CONFIRMED');
      await db.from('meeting_reminders').insert([{ booking_id: booking.id, reminder_kind: '24_HOURS', scheduled_for: new Date(new Date(booking.start_time_utc).getTime() - 24 * 60 * 60 * 1000).toISOString() }, { booking_id: booking.id, reminder_kind: '1_HOUR', scheduled_for: new Date(new Date(booking.start_time_utc).getTime() - 60 * 60 * 1000).toISOString() }]);
    } else {
      await sendBookingReceived(emailData);
      await sendOwnerBookingNotice(emailData, 'REQUESTED');
    }
    await db.from('audit_logs').insert({ action: 'BOOKING_CREATED', target_type: 'meeting_bookings', target_id: booking.id, metadata: { status: booking.status } });
    return json({ bookingReference: booking.booking_reference, status: booking.status }, 200, origin);
  } catch (error) {
    console.error(error);
    return json({ error: error instanceof Error ? error.message : 'BOOKING_FAILED' }, 400, origin);
  }
});
```

---

## File 9: `supabase/functions/visitor-booking/index.ts`

```ts
import { adminClient, clean, json, options, tokenHash } from '../_shared/http.ts';
import { ensureOrigin } from '../_shared/security.ts';

Deno.serve(async request => {
  const origin = request.headers.get('origin');
  const preflight = options(request);
  if (preflight) return preflight;
  if (request.method !== 'POST' || !ensureOrigin(request)) return json({ error: 'FORBIDDEN' }, 403, origin);
  try {
    const body = await request.json();
    const token = clean(body.token, 256);
    const mode = clean(body.mode, 16);
    if (!token || !['reschedule', 'cancel'].includes(mode)) return json({ error: 'INVALID_REQUEST' }, 400, origin);
    const db = adminClient();
    const field = mode === 'reschedule' ? 'reschedule_token_hash' : 'cancel_token_hash';
    const expiry = mode === 'reschedule' ? 'reschedule_token_expires_at' : 'cancel_token_expires_at';
    const { data, error } = await db.from('meeting_bookings').select('id,booking_reference,visitor_name,visitor_email,visitor_company,visitor_role,meeting_purpose,visitor_timezone,start_time_utc,end_time_utc,duration_minutes,status,meeting_type_id,meeting_types(name,description)').eq(field, await tokenHash(token)).gt(expiry, new Date().toISOString()).single();
    if (error || !data) return json({ error: 'BOOKING_NOT_FOUND' }, 404, origin);
    return json({ booking: data, mode }, 200, origin);
  } catch (error) {
    console.error(error);
    return json({ error: error instanceof Error ? error.message : 'VISITOR_BOOKING_FAILED' }, 400, origin);
  }
});
```

---

## File 10: `supabase/functions/visitor-booking-action/index.ts`

```ts
import { adminClient, clean, json, options, tokenHash } from '../_shared/http.ts';
import { ensureOrigin } from '../_shared/security.ts';
import { cancelCalendarEvent } from '../_shared/calendar.ts';

Deno.serve(async request => {
  const origin = request.headers.get('origin');
  const preflight = options(request);
  if (preflight) return preflight;
  if (request.method !== 'POST' || !ensureOrigin(request)) return json({ error: 'FORBIDDEN' }, 403, origin);
  try {
    const body = await request.json();
    const token = clean(body.token, 256);
    const action = clean(body.action, 16).toLowerCase();
    if (!token || !['cancel'].includes(action)) return json({ error: 'INVALID_REQUEST' }, 400, origin);
    const db = adminClient();
    const hash = await tokenHash(token);
    const { data: booking, error: lookupError } = await db.from('meeting_bookings').select('id,google_calendar_event_id,status').eq('cancel_token_hash', hash).gt('cancel_token_expires_at', new Date().toISOString()).single();
    if (lookupError || !booking) return json({ error: 'BOOKING_NOT_FOUND' }, 404, origin);
    if (!['PENDING', 'CONFIRMED', 'RESCHEDULED'].includes(booking.status)) return json({ error: 'BOOKING_NOT_CANCELLABLE' }, 409, origin);
    await cancelCalendarEvent(booking.google_calendar_event_id);
    const { data: updated, error } = await db.from('meeting_bookings').update({ status: 'CANCELLED' }).eq('id', booking.id).in('status', ['PENDING', 'CONFIRMED', 'RESCHEDULED']).select('id').maybeSingle();
    if (error) throw error;
    if (!updated) return json({ error: 'BOOKING_NOT_CANCELLABLE' }, 409, origin);
    return json({ ok: true, status: 'CANCELLED' }, 200, origin);
  } catch (error) {
    console.error(error);
    return json({ error: error instanceof Error ? error.message : 'VISITOR_BOOKING_ACTION_FAILED' }, 400, origin);
  }
});
```

---

## File 11: `supabase/functions/send-reminders/index.ts`

```ts
import { adminClient, json, options } from '../_shared/http.ts';
import { ensureOrigin } from '../_shared/security.ts';
import { sendBookingConfirmed } from '../_shared/email.ts';

Deno.serve(async request => {
  const origin = request.headers.get('origin');
  const preflight = options(request);
  if (preflight) return preflight;
  if (request.method !== 'POST' || !ensureOrigin(request)) return json({ error: 'FORBIDDEN' }, 403, origin);
  const secret = request.headers.get('x-reminder-secret');
  if (!Deno.env.get('REMINDER_CRON_SECRET') || secret !== Deno.env.get('REMINDER_CRON_SECRET')) return json({ error: 'FORBIDDEN' }, 403, origin);
  try {
    const db = adminClient();
    const { data: reminders, error } = await db.from('meeting_reminders').select('id,reminder_kind,meeting_bookings!inner(booking_reference,visitor_name,visitor_email,visitor_company,start_time_utc,end_time_utc,visitor_timezone,google_meet_link,meeting_types(name))').is('sent_at', null).lte('scheduled_for', new Date().toISOString()).eq('meeting_bookings.status', 'CONFIRMED').limit(100);
    if (error) throw error;
    let sent = 0;
    for (const reminder of reminders ?? []) {
      const booking = reminder.meeting_bookings as any;
      await sendBookingConfirmed({ visitorName: booking.visitor_name, visitorEmail: booking.visitor_email, visitorCompany: booking.visitor_company, meetingType: booking.meeting_types?.name ?? 'Professional Meeting', startTimeUtc: booking.start_time_utc, endTimeUtc: booking.end_time_utc, timezone: booking.visitor_timezone, meetingLink: booking.google_meet_link, bookingReference: booking.booking_reference });
      const { error: updateError } = await db.from('meeting_reminders').update({ sent_at: new Date().toISOString() }).eq('id', reminder.id).is('sent_at', null);
      if (updateError) throw updateError;
      sent += 1;
    }
    return json({ sent }, 200, origin);
  } catch (error) {
    console.error(error);
    return json({ error: error instanceof Error ? error.message : 'REMINDER_FAILED' }, 400, origin);
  }
});
```

---

## File 12: `supabase/functions/admin-availability/index.ts`

```ts
import { adminClient, clean, json, options } from '../_shared/http.ts';
import { ensureOrigin, requireAdmin } from '../_shared/security.ts';

Deno.serve(async request => {
  const origin = request.headers.get('origin');
  const preflight = options(request);
  if (preflight) return preflight;
  if (request.method !== 'POST' || !ensureOrigin(request)) return json({ error: 'FORBIDDEN' }, 403, origin);
  try {
    const admin = await requireAdmin(request);
    const body = await request.json().catch(() => ({}));
    const db = adminClient();
    if (body.action === 'update-rule') {
      const id = clean(body.id, 64);
      const patch = { start_local: clean(body.startLocal, 5), end_local: clean(body.endLocal, 5), timezone: clean(body.timezone, 100), slot_interval_minutes: Number(body.slotIntervalMinutes), buffer_before_minutes: Number(body.bufferBeforeMinutes), buffer_after_minutes: Number(body.bufferAfterMinutes), active: Boolean(body.active) };
      if (!id || !/^\d{2}:\d{2}$/.test(patch.start_local) || !/^\d{2}:\d{2}$/.test(patch.end_local) || !Number.isInteger(patch.slot_interval_minutes)) return json({ error: 'INVALID_RULE' }, 400, origin);
      const { error } = await db.from('availability_rules').update(patch).eq('id', id);
      if (error) throw error;
      await db.from('audit_logs').insert({ actor_id: admin.id, action: 'AVAILABILITY_RULE_UPDATED', target_type: 'availability_rule', metadata: { id } });
    } else if (body.action === 'add-override') {
      const startsAt = new Date(clean(body.startsAt, 40));
      const endsAt = new Date(clean(body.endsAt, 40));
      const kind = clean(body.kind, 16);
      if (!['BLOCKED', 'VACATION', 'CUSTOM'].includes(kind) || Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) return json({ error: 'INVALID_OVERRIDE' }, 400, origin);
      const { error } = await db.from('availability_overrides').insert({ kind, starts_at: startsAt.toISOString(), ends_at: endsAt.toISOString(), reason: clean(body.reason, 500) });
      if (error) throw error;
      await db.from('audit_logs').insert({ actor_id: admin.id, action: 'AVAILABILITY_OVERRIDE_CREATED', target_type: 'availability_override', metadata: { kind } });
    } else if (body.action === 'delete-override') {
      const id = clean(body.id, 64);
      const { error } = await db.from('availability_overrides').delete().eq('id', id);
      if (error) throw error;
      await db.from('audit_logs').insert({ actor_id: admin.id, action: 'AVAILABILITY_OVERRIDE_DELETED', target_type: 'availability_override', metadata: { id } });
    }
    const [{ data: rules, error: rulesError }, { data: overrides, error: overridesError }, { data: types, error: typesError }] = await Promise.all([db.from('availability_rules').select('*').order('weekday').order('start_local'), db.from('availability_overrides').select('*').order('starts_at'), db.from('meeting_types').select('*').order('sort_order')]);
    if (rulesError) throw rulesError;
    if (overridesError) throw overridesError;
    if (typesError) throw typesError;
    return json({ rules: rules ?? [], overrides: overrides ?? [], meetingTypes: types ?? [] }, 200, origin);
  } catch (error) {
    console.error(error);
    const message = error instanceof Error ? error.message : 'AVAILABILITY_ADMIN_FAILED';
    return json({ error: message }, message === 'UNAUTHORIZED' || message === 'FORBIDDEN' ? 403 : 400, origin);
  }
});
```

---

## File 13: `supabase/functions/admin-booking-action/index.ts`

```ts
import { adminClient, clean, json, options } from '../_shared/http.ts';
import { ensureOrigin, requireAdmin } from '../_shared/security.ts';
import { cancelCalendarEvent, createOrUpdateCalendarEvent } from '../_shared/calendar.ts';
import { sendBookingConfirmed, sendOwnerBookingNotice } from '../_shared/email.ts';

Deno.serve(async request => {
  const origin = request.headers.get('origin');
  const preflight = options(request);
  if (preflight) return preflight;
  if (request.method !== 'POST' || !ensureOrigin(request)) return json({ error: 'FORBIDDEN' }, 403, origin);
  try {
    const admin = await requireAdmin(request);
    const body = await request.json();
    const action = clean(body.action, 32).toLowerCase();
    const bookingId = clean(body.bookingId, 64);
    if (!bookingId || !['approve', 'reject', 'cancel'].includes(action)) return json({ error: 'INVALID_ACTION' }, 400, origin);
    const db = adminClient();
    const { data: booking, error: bookingError } = await db.from('meeting_bookings').select('*,meeting_types(name,video_mode)').eq('id', bookingId).single();
    if (bookingError || !booking) return json({ error: 'BOOKING_NOT_FOUND' }, 404, origin);
    if (action === 'reject') {
      const { error } = await db.from('meeting_bookings').update({ status: 'REJECTED' }).eq('id', booking.id);
      if (error) throw error;
    } else if (action === 'cancel') {
      await cancelCalendarEvent(booking.google_calendar_event_id);
      const { error } = await db.from('meeting_bookings').update({ status: 'CANCELLED' }).eq('id', booking.id);
      if (error) throw error;
    } else {
      const meeting = { bookingReference: booking.booking_reference, visitorName: booking.visitor_name, visitorEmail: booking.visitor_email, visitorCompany: booking.visitor_company, visitorRole: booking.visitor_role, meetingType: booking.meeting_types?.name ?? 'Professional Meeting', startTimeUtc: booking.start_time_utc, endTimeUtc: booking.end_time_utc, timezone: booking.visitor_timezone, notes: booking.additional_message, googleCalendarEventId: booking.google_calendar_event_id };
      const calendar = await createOrUpdateCalendarEvent(meeting);
      const { error } = await db.from('meeting_bookings').update({ status: 'CONFIRMED', google_calendar_event_id: calendar.eventId, google_meet_link: calendar.meetingLink }).eq('id', booking.id);
      if (error) throw error;
      await sendBookingConfirmed({ ...meeting, meetingLink: calendar.meetingLink });
      await sendOwnerBookingNotice(meeting, 'CONFIRMED');
    }
    await db.from('audit_logs').insert({ actor_id: admin.id, action: `BOOKING_${action.toUpperCase()}`, target_type: 'meeting_bookings`, target_id: booking.id, metadata: { previousStatus: booking.status } });
    return json({ ok: true }, 200, origin);
  } catch (error) {
    console.error(error);
    const message = error instanceof Error ? error.message : 'BOOKING_ACTION_FAILED';
    return json({ error: message }, message === 'UNAUTHORIZED' || message === 'FORBIDDEN' ? 403 : 400, origin);
  }
});
```

---

## File 14: `supabase/functions/admin-dashboard/index.ts`

```ts
import { adminClient, json, options } from '../_shared/http.ts';
import { ensureOrigin, requireAdmin } from '../_shared/security.ts';

Deno.serve(async request => {
  const origin = request.headers.get('origin');
  const preflight = options(request);
  if (preflight) return preflight;
  if (request.method !== 'POST' || !ensureOrigin(request)) return json({ error: 'FORBIDDEN' }, 403, origin);
  try {
    await requireAdmin(request);
    const db = adminClient();
    const [{ data: bookings, error: bookingsError }, { data: messages, error: messagesError }] = await Promise.all([
      db.from('meeting_bookings').select('*,meeting_types(name,slug)').order('start_time_utc', { ascending: true }).limit(200),
      db.from('contact_messages').select('*').order('created_at', { ascending: false }).limit(200),
    ]);
    if (bookingsError) throw bookingsError;
    if (messagesError) throw messagesError;
    const now = new Date().toISOString();
    const upcoming = (bookings ?? []).filter(booking => booking.start_time_utc >= now && ['PENDING', 'CONFIRMED', 'RESCHEDULED'].includes(booking.status));
    return json({ bookings: bookings ?? [], messages: messages ?? [], metrics: { totalBookings: bookings?.length ?? 0, upcomingBookings: upcoming.length, pendingBookings: (bookings ?? []).filter(booking => booking.status === 'PENDING').length, newMessages: (messages ?? []).filter(message => message.status === 'NEW').length, priorityMessages: (messages ?? []).filter(message => message.is_priority && message.status !== 'ARCHIVED').length } }, 200, origin);
  } catch (error) {
    console.error(error);
    const message = error instanceof Error ? error.message : 'ADMIN_DASHBOARD_FAILED';
    return json({ error: message }, message === 'UNAUTHORIZED' || message === 'FORBIDDEN' ? 403 : 400, origin);
  }
});
```

---

## After creating all functions — set secrets

In Supabase Dashboard → `portfolio-backend` → Settings → Edge Functions → Environment variables:

| Key | Value |
|-----|-------|
| `ALLOWED_ORIGINS` | `https://abhiiibabariya-dev.github.io,http://localhost:5173` |
| `RESEND_API_KEY` | your Resend API key |
| `GOOGLE_CLIENT_ID` | your Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | your Google OAuth client secret |
| `GOOGLE_REFRESH_TOKEN` | your Google OAuth refresh token |
| `GOOGLE_CALENDAR_ID` | `primary` (or your calendar ID) |
| `EMAIL_FROM` | your verified Resend sender email |
| `OWNER_EMAIL` | your email address |
| `REMINDER_CRON_SECRET` | any strong random string |
| `SUPABASE_URL` | (already set) |
| `SUPABASE_SERVICE_ROLE_KEY` | (already set) |

---

## GitHub Secrets (for frontend)

In your GitHub repo → Settings → Secrets and variables → Actions:

| Key | Value |
|-----|-------|
| `VITE_SUPABASE_URL` | `https://<your-project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | your Supabase anon key |

These must point to `portfolio-backend`.

---

## Verify

Open `https://abhiiibabariya-dev.github.io/portfolio/` and try booking a conversation. Share any error you see and I'll help debug it.