// Parseur de fichiers et abonnements .ics (iCalendar) avec support webcal:// et UTC
import type { TaskItem, TaskRecurrence } from '@/types';
import { guessIcon, guessColor } from './nlp';
import { toLocalDateStr } from './dateUtils';

interface VEvent {
  summary?: string;
  dtstart?: string;
  dtend?: string;
  uid?: string;
  description?: string;
  rrule?: string;
}

/**
 * Normalise une URL de calendrier (convertit webcal:// en https://)
 */
export function normalizeICSUrl(url: string): string {
  return url.trim().replace(/^webcal:\/\//i, 'https://');
}

/**
 * Parse une date iCal (YYYYMMDD, YYYYMMDDTHHmmss, ou YYYYMMDDTHHmmssZ en UTC)
 */
function parseICalDate(dateStr: string): { date: string; time: string | null; ms: number } {
  const isUTC = dateStr.trim().endsWith('Z');
  const clean = dateStr.replace(/[^0-9]/g, '');

  if (clean.length >= 8) {
    const year = parseInt(clean.substring(0, 4), 10);
    const month = parseInt(clean.substring(4, 6), 10) - 1;
    const day = parseInt(clean.substring(6, 8), 10);

    if (clean.length >= 12) {
      const hour = parseInt(clean.substring(8, 10), 10);
      const minute = parseInt(clean.substring(10, 12), 10);
      const second = clean.length >= 14 ? parseInt(clean.substring(12, 14), 10) : 0;

      const d = isUTC
        ? new Date(Date.UTC(year, month, day, hour, minute, second))
        : new Date(year, month, day, hour, minute, second);

      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return { date: toLocalDateStr(d), time: `${hh}:${mm}`, ms: d.getTime() };
    }

    const d = new Date(year, month, day);
    return { date: toLocalDateStr(d), time: null, ms: d.getTime() };
  }

  const now = new Date();
  return { date: toLocalDateStr(now), time: null, ms: now.getTime() };
}

function mapRRule(rrule?: string): TaskRecurrence {
  if (!rrule) return 'none';
  const upper = rrule.toUpperCase();
  if (upper.includes('FREQ=DAILY')) return 'daily';
  if (upper.includes('FREQ=WEEKLY')) return 'weekly';
  if (upper.includes('FREQ=MONTHLY')) return 'monthly';
  return 'none';
}

function unescapeICSText(str: string): string {
  return str
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}

/**
 * Parse le contenu d'un fichier .ics et retourne une liste de TaskItem
 */
export function parseICS(content: string, customColor?: string): TaskItem[] {
  const tasks: TaskItem[] = [];
  const lines = content
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n[ \t]/g, '')
    .split('\n');

  let currentEvent: VEvent | null = null;

  for (const line of lines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const key = line.substring(0, colonIdx).split(';')[0].toUpperCase();
    const value = line.substring(colonIdx + 1).trim();

    if (key === 'BEGIN' && value.toUpperCase() === 'VEVENT') {
      currentEvent = {};
    } else if (key === 'END' && value.toUpperCase() === 'VEVENT' && currentEvent) {
      if (currentEvent.summary && currentEvent.dtstart) {
        const start = parseICalDate(currentEvent.dtstart);
        let durationMinutes = 60;

        if (currentEvent.dtend) {
          const end = parseICalDate(currentEvent.dtend);
          const diff = Math.round((end.ms - start.ms) / 60000);
          if (diff > 0) durationMinutes = Math.min(diff, 24 * 60);
        }

        const title = unescapeICSText(currentEvent.summary);
        const externalKey = currentEvent.uid
          ? `${currentEvent.uid}__${start.date}__${start.time ?? 'allday'}`
          : `${title}__${start.date}__${start.time ?? 'allday'}`;

        tasks.push({
          id: `ics-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
          title,
          notes: currentEvent.description ? unescapeICSText(currentEvent.description) : undefined,
          date: start.date,
          startTime: start.time,
          durationMinutes,
          isAllDay: !start.time,
          completed: false,
          completedDates: [],
          color: customColor ?? guessColor(title),
          icon: guessIcon(title),
          recurrence: mapRRule(currentEvent.rrule),
          alerts: [],
          energyLevel: 1,
          subtasks: [],
          source: 'calendar_ics',
          externalId: externalKey,
          createdAt: Date.now(),
        });
      }
      currentEvent = null;
    } else if (currentEvent) {
      switch (key) {
        case 'SUMMARY':
          currentEvent.summary = value;
          break;
        case 'DTSTART':
          currentEvent.dtstart = value;
          break;
        case 'DTEND':
          currentEvent.dtend = value;
          break;
        case 'UID':
          currentEvent.uid = value;
          break;
        case 'DESCRIPTION':
          currentEvent.description = value;
          break;
        case 'RRULE':
          currentEvent.rrule = value;
          break;
      }
    }
  }

  return tasks;
}

async function tryFetchICS(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const text = await res.text();
    if (text.includes('BEGIN:VCALENDAR') || text.includes('BEGIN:VEVENT')) {
      return text;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Importe un flux .ics depuis une URL (webcal:// ou https://)
 * Essaie le proxy de l'app (/api/ics-proxy), puis un accès direct.
 */
export async function importICSFromURL(rawUrl: string, customColor?: string): Promise<TaskItem[]> {
  const normalizedUrl = normalizeICSUrl(rawUrl);

  // Proxy de l'app (fonction Vercel en production, middleware Vite en local),
  // puis accès direct si le calendrier autorise le CORS. Plus de proxy public
  // tiers : l'adresse d'un calendrier privé ne doit pas fuiter.
  const candidates = [
    `/api/ics-proxy?url=${encodeURIComponent(normalizedUrl)}`,
    normalizedUrl,
  ];

  for (const endpoint of candidates) {
    const text = await tryFetchICS(endpoint);
    if (text) {
      return parseICS(text, customColor);
    }
  }

  throw new Error("Impossible de récupérer le calendrier. Vérifie que le lien public iCloud/Google est bien actif.");
}
