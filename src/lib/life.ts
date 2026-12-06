/**
 * "What's your week like?" — the person's work and when they can train, picked in Customize
 * (optional, two taps). Everything here turns those two answers into plain-words parts of the plan:
 * how it was tailored, rules for their schedule, a reminder time and a line on the Today screen.
 */

export type Work = 'nine5' | 'shifts' | 'nights' | 'student' | 'home' | 'varies';
export type TrainTime = 'early' | 'lunch' | 'after' | 'late' | 'varies';
export type Life = { work?: Work; time?: TrainTime };

export const WORK: { v: Work; t: string }[] = [
  { v: 'nine5', t: '9-to-5' },
  { v: 'shifts', t: 'Shift work' },
  { v: 'nights', t: 'Night shifts' },
  { v: 'student', t: 'Student' },
  { v: 'home', t: 'Work from home' },
  { v: 'varies', t: 'All over the place' },
];

export const TIMES: { v: TrainTime; t: string }[] = [
  { v: 'early', t: 'Early morning' },
  { v: 'lunch', t: 'Lunch break' },
  { v: 'after', t: 'After work or class' },
  { v: 'late', t: 'Late at night' },
  { v: 'varies', t: 'It changes' },
];

const WORK_WORDS: Record<Work, string> = {
  nine5: 'your 9-to-5', shifts: 'your shifts', nights: 'your night shifts', student: 'your classes', home: 'working from home', varies: 'a schedule that changes every week',
};
const TIME_WORDS: Record<TrainTime, string> = {
  early: 'early in the morning', lunch: 'on your lunch break', after: 'after work', late: 'late at night', varies: 'whenever you can fit it in',
};

export const workLabel = (w?: Work) => WORK.find((x) => x.v === w)?.t || '';
export const timeLabel = (t?: TrainTime) => TIMES.find((x) => x.v === t)?.t || '';

/** "after work" said the way a student hears it. */
function timeWords(l: Life) {
  if (l.time === 'after' && l.work === 'student') return 'after class';
  if (l.time === 'after' && l.work === 'nights') return 'before your shift';
  return l.time ? TIME_WORDS[l.time] : '';
}

/** How the plan was tailored, for the "Built for you" list. */
export function lifePersonal(l: Life): string[] {
  if (!l.work && !l.time) return [];
  const around = l.work ? `Built around ${WORK_WORDS[l.work]}` : 'Built around your week';
  const when = l.time ? `, with your workouts ${timeWords(l)}` : '';
  return [`${around}${when}. Your meal timing${reminderTime(l.time) ? ' and workout reminders follow' : ' follows'} that.`];
}

/** Rules for their schedule. They sit on the plan with the rest of their rules. */
export function lifeRules(l: Life): string[] {
  const r: string[] = [];
  switch (l.time) {
    case 'early': r.push('You train early, so keep it light before: a banana or a shake is plenty. Then make breakfast your biggest protein meal of the day.'); break;
    case 'lunch': r.push('You train at lunch, so eat a real breakfast with protein, lift, then have lunch right after. Keep a shake at work for days you run late.'); break;
    case 'after': r.push(`You train ${timeWords(l)}, so have your afternoon snack about 2 hours before you lift, then dinner after. That's when most guys skip the gym, so the snack is what gets you there.`); break;
    case 'late': r.push('You train late, so keep dinner light and early, then have a protein shake or yogurt after you lift. You won\'t go to bed hungry.'); break;
    case 'varies': r.push('Your training time changes, so aim for the workouts, not the days: get each one in when you can, with a rest day between the hard ones.'); break;
  }
  switch (l.work) {
    case 'nine5': r.push('Desk days: a 10-minute walk at lunch is the easiest 1,500 steps of your day.'); break;
    case 'shifts': r.push('On shift days, pack two meals and a protein snack. What you bring is what you eat.'); break;
    case 'nights': r.push('On night shifts, your "morning" is when you wake up. Run your meals in order from then, not by the clock, and keep your last meal light before you sleep.'); break;
    case 'student': r.push('Class days: keep a protein bar or jerky in your bag. Your takeout orders work for campus food too.'); break;
    case 'home': r.push('Working from home: eat at set times, not whenever you walk past the kitchen. Take your calls on a walk when you can.'); break;
    case 'varies': r.push('When your week is chaos, keep two things fixed: your protein and your steps. Everything else can flex.'); break;
  }
  return r;
}

/** When the workout reminder should go off: about an hour before they usually train. */
export function reminderTime(t?: TrainTime): { hour: number; minute: number } | null {
  switch (t) {
    case 'early': return { hour: 5, minute: 30 };
    case 'lunch': return { hour: 11, minute: 0 };
    case 'after': return { hour: 16, minute: 30 };
    case 'late': return { hour: 19, minute: 30 };
    default: return null;
  }
}

/** One line under today's workout: "Push day, after work." */
export function todayWhen(l: Life | undefined, isToday: boolean): string {
  if (!l?.time || !isToday || l.time === 'varies') return '';
  const w = timeWords(l);
  return w ? w.charAt(0).toUpperCase() + w.slice(1) : '';
}
