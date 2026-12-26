const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const compact = (iso: string) => iso.replace(/-/g, '');

function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = ' ' + rest.slice(74);
  }
  out.push(rest);
  return out.join('\r\n');
}

export interface ReminderInput {
  uid: string;
  date: string; // ISO date of the expected charge
  title: string;
  description: string;
  url?: string;
  /** Days before the charge to fire the reminder. */
  leadDays?: number;
  now?: Date;
}

/** Builds an all-day calendar event a few days before a charge, with an alarm. */
export function buildIcs(r: ReminderInput): string {
  const lead = r.leadDays ?? 3;
  const charge = new Date(`${r.date}T00:00:00Z`);
  const remind = new Date(charge.getTime() - lead * 86_400_000);
  const remindIso = remind.toISOString().slice(0, 10);
  const next = new Date(remind.getTime() + 86_400_000).toISOString().slice(0, 10);
  const stamp = (r.now ?? new Date()).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Say No More//saynomore.app//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${r.uid}@saynomore.app`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${compact(remindIso)}`,
    `DTEND;VALUE=DATE:${compact(next)}`,
    `SUMMARY:${esc(r.title)}`,
    `DESCRIPTION:${esc(r.description)}`,
    ...(r.url ? [`URL:${r.url}`] : []),
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(r.title)}`,
    'TRIGGER:PT9H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}
