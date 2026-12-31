import { blood } from './blood.ts';

export const schedulePauseAfterFailures = 10;

export type ScheduleFrequency = 'daily' | 'weekdays' | 'weekends' | 'weekly' | 'monthly' | 'custom';
export const scheduleWeekDays = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

function timing(cron: string) {
  return JSON.parse(blood.text('nod_timing', cron.trim().replace(/\s+/g, ' '))) as {
    frequency: ScheduleFrequency;
    time: string;
    day: string;
    label: string;
    times: string[];
  };
}

export function readSchedule(cron: string) {
  const { frequency, time, day } = timing(cron);
  return { frequency, time, day };
}

export function scheduleLabel(
  cron: string,
  formatClock: (value: string) => string = (value) => value,
) {
  const { label, times } = timing(cron);
  if (!times.length) return label;
  const clocks = times.map((time) => formatClock(time));
  return (
    label +
    ' at ' +
    (clocks.length === 1 ? clocks[0] : clocks.slice(0, -1).join(', ') + ' and ' + clocks.at(-1))
  );
}
