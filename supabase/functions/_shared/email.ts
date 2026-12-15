type MeetingEmail = {
  visitorName: string;
  visitorEmail: string;
  visitorCompany: string;
  visitorRole: string;
  meetingType: string;
  startTimeUtc: string;
  endTimeUtc: string;
  timezone: string;
  meetingLink?: string | null;
  bookingReference: string;
  rescheduleUrl?: string;
  cancelUrl?: string;
};

type EmailMetadata = {
  from: string;
  to: string;
  department: string;
  purpose: string;
  reference: string;
  timestamp: string;
};

const ownerEmail = () => Deno.env.get('OWNER_EMAIL')!;
const from = () => Deno.env.get('EMAIL_FROM')!;
const escapeHtml = (value: string) => value.replace(/[&<>'"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]!);

const shell = (title: string, content: string) => `<!doctype html><html><body style="margin:0;background:#0a0a0b;color:#f0efea;font-family:ui-monospace,SFMono-Regular,Menlo,monospace"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="padding:28px"><table role="presentation" width="100%" style="max-width:640px;margin:auto;background:#0f0f10;border:1px solid #2a2a30"><tr><td style="padding:28px"><div style="color:#c8a96b;font-size:12px;letter-spacing:2px">ABHI_SEC // SYSTEM MESSAGE</div><h1 style="font-size:24px;margin:20px 0;color:#f0efea">${title}</h1>${content}<hr style="border:0;border-top:1px solid #2a2a30;margin:24px 0"><p style="color:#8a8a96;font-size:12px;line-height:1.6;margin:0">Abhishek Babariya · Cybersecurity Professional<br>DFIR · Incident Response · Security Operations</p></td></tr></table></td></tr></table></body></html>`;

const local = (dateTime: string, timezone: string) => new Intl.DateTimeFormat('en-IN', { timeZone: timezone, dateStyle: 'full', timeStyle: 'short' }).format(new Date(dateTime));

const emailMeta = (purpose: string, to: string, reference: string): EmailMetadata => ({
  from: from(),
  to,
  department: 'Information Security Group · DFIR & Risk',
  purpose,
  reference,
  timestamp: new Date().toISOString(),
});

export const sendEmail = async (to: string, subject: string, html: string, attachments?: { filename: string; content: string }[]) => {
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key) throw new Error('Email delivery is not configured.');
  const response = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: from(), to: [to], subject, html, attachments }) });
  if (!response.ok) throw new Error(`Email delivery failed: ${await response.text()}`);
  return response.json();
};

export const sendContactEmails = async (contact: { name: string; email: string; company: string; subject: string; message: string; isPriority: boolean }) => {
  const priority = contact.isPriority ? 'PRIORITY RECRUITER INQUIRY' : 'NEW PORTFOLIO INQUIRY';
  const reference = `MSG-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const meta = emailMeta(priority, ownerEmail(), reference);
  const visitorMeta = emailMeta('MESSAGE RECEIPT', contact.email, reference);

  await Promise.all([
    sendEmail(ownerEmail(), `${priority}: ${contact.subject}`, shell(`${priority}`, `<table style="width:100%;font-family:monospace;font-size:13px;color:#f0efea"><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>FROM</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${escapeHtml(contact.name)}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>EMAIL</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${escapeHtml(contact.email)}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>COMPANY</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${escapeHtml(contact.company)}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>SUBJECT</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${escapeHtml(contact.subject)}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>DEPARTMENT</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${meta.department}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>REFERENCE</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${meta.reference}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>TIMESTAMP (UTC)</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${meta.timestamp}</td></tr></table><pre style="white-space:pre-wrap;color:#c8c8d0;margin-top:16px">${escapeHtml(contact.message)}</pre>`)),
    sendEmail(contact.email, 'Your message has been received', shell('MESSAGE RECEIVED', `<table style="width:100%;font-family:monospace;font-size:13px;color:#f0efea"><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>TO</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${escapeHtml(contact.name)}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>FROM</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">Abhishek Babariya (Information Security)</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>DEPARTMENT</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${visitorMeta.department}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>REFERENCE</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${visitorMeta.reference}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>TIMESTAMP (UTC)</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${visitorMeta.timestamp}</td></tr></table><p>Hello ${escapeHtml(contact.name)},</p><p>Your message has been securely delivered. Abhishek will review it and respond through the appropriate channel.</p><p style="color:#c8a96b">STATUS: TRANSMISSION RECEIVED</p>`)),
  ]);
};

const toBase64 = (value: string) => btoa(String.fromCodePoint(...new TextEncoder().encode(value)));

export const icsAttachment = (meeting: MeetingEmail) => {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const dt = (value: string) => new Date(value).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ABHI_SEC//Meeting//EN', 'METHOD:REQUEST', 'BEGIN:VEVENT', `UID:${meeting.bookingReference}@abhi-sec`, `DTSTAMP:${stamp}`, `DTSTART:${dt(meeting.startTimeUtc)}`, `DTEND:${dt(meeting.endTimeUtc)}`, `SUMMARY:Recruiter Interview – ${meeting.visitorCompany}`, `DESCRIPTION:Meeting Type: ${meeting.meetingType}\\nRecruiter: ${meeting.visitorName}\\n${meeting.meetingLink ? `Join: ${meeting.meetingLink}` : ''}`, `ATTENDEE;CN=${meeting.visitorName}:MAILTO:${meeting.visitorEmail}`, 'END:VEVENT', 'END:VCALENDAR'];
  return { filename: 'abhi-sec-meeting.ics', content: toBase64(lines.join('\r\n')) };
};

export const sendBookingConfirmed = (meeting: MeetingEmail) => sendEmail(meeting.visitorEmail, 'Interview Confirmed – Abhishek Babariya', shell('MEETING CONFIRMED', `<table style="width:100%;font-family:monospace;font-size:13px;color:#f0efea"><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>TO</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${escapeHtml(meeting.visitorName)}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>FROM</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">Abhishek Babariya (Information Security)</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>DEPARTMENT</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">Information Security Group · DFIR & Risk</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>BOOKING REFERENCE</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${meeting.bookingReference}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>MEETING TYPE</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${escapeHtml(meeting.meetingType)}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>DATE & TIME</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${local(meeting.startTimeUtc, meeting.timezone)} (${escapeHtml(meeting.timezone)})</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>STATUS</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">CONFIRMED</td></tr></table><p>Hello ${escapeHtml(meeting.visitorName)},</p><p>Your meeting is confirmed.</p><p><strong>Type:</strong> ${escapeHtml(meeting.meetingType)}<br><strong>Date & time:</strong> ${local(meeting.startTimeUtc, meeting.timezone)}<br><strong>Reference:</strong> ${meeting.bookingReference}</p>${meeting.meetingLink ? `<p><a style="display:inline-block;background:#c8a96b;color:#0a0a0b;padding:12px 16px;text-decoration:none" href="${escapeHtml(meeting.meetingLink)}">JOIN MEETING</a></p>` : ''}${meeting.rescheduleUrl ? `<p><a href="${escapeHtml(meeting.rescheduleUrl)}">RESCHEDULE MEETING</a> · <a href="${escapeHtml(meeting.cancelUrl ?? '')}">CANCEL MEETING</a></p>` : ''}`), [icsAttachment(meeting)]);

export const sendBookingReceived = (meeting: MeetingEmail) => sendEmail(meeting.visitorEmail, 'Meeting Request Received', shell('MEETING REQUEST RECEIVED', `<table style="width:100%;font-family:monospace;font-size:13px;color:#f0efea"><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>TO</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${escapeHtml(meeting.visitorName)}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>FROM</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">Abhishek Babariya (Information Security)</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>DEPARTMENT</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">Information Security Group · DFIR & Risk</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>BOOKING REFERENCE</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${meeting.bookingReference}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>MEETING TYPE</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${escapeHtml(meeting.meetingType)}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>TIME</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${local(meeting.startTimeUtc, meeting.timezone)} (${escapeHtml(meeting.timezone)})</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>STATUS</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">PENDING CONFIRMATION</td></tr></table><p>Hello ${escapeHtml(meeting.visitorName)},</p><p>Your request is recorded and is awaiting confirmation.</p><p><strong>Type:</strong> ${escapeHtml(meeting.meetingType)}<br><strong>Time:</strong> ${local(meeting.startTimeUtc, meeting.timezone)} (${escapeHtml(meeting.timezone)})</p><p style="color:#c8a96b">STATUS: PENDING CONFIRMATION</p>`));

export const sendOwnerBookingNotice = (meeting: MeetingEmail, status: string) => sendEmail(ownerEmail(), `NEW RECRUITER MEETING ${status}`, shell(`MEETING ${status}`, `<table style="width:100%;font-family:monospace;font-size:13px;color:#f0efea"><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>TO</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">Abhishek Babariya (Owner)</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>FROM</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">Portfolio Booking System</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>DEPARTMENT</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">Information Security Group · DFIR & Risk</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>BOOKING REFERENCE</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${meeting.bookingReference}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>RECRUITER</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${escapeHtml(meeting.visitorName)}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>COMPANY</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${escapeHtml(meeting.visitorCompany)}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>ROLE</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${escapeHtml(meeting.visitorRole)}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>EMAIL</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${escapeHtml(meeting.visitorEmail)}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>MEETING TYPE</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${escapeHtml(meeting.meetingType)}</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>TIME</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${local(meeting.startTimeUtc, meeting.timezone)} (${escapeHtml(meeting.timezone)})</td></tr><tr><td style="padding:6px 0;border-bottom:1px solid #2a2a30"><b>STATUS</b></td><td style="padding:6px 0;border-bottom:1px solid #2a2a30">${status}</td></tr></table><p><strong>Recruiter:</strong> ${escapeHtml(meeting.visitorName)}<br><strong>Company:</strong> ${escapeHtml(meeting.visitorCompany)}<br><strong>Email:</strong> ${escapeHtml(meeting.visitorEmail)}<br><strong>Type:</strong> ${escapeHtml(meeting.meetingType)}<br><strong>Time:</strong> ${local(meeting.startTimeUtc, meeting.timezone)}</p>`));

export type { EmailMetadata };
