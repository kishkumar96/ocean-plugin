// Time display helpers. Forecast times are UTC; Tuvalu local time (TVT) is
// UTC+12 all year (no daylight saving).
export const LOCAL_TIME_ZONE = 'Pacific/Funafuti';
export const LOCAL_TIME_LABEL = 'TVT';

const partsOf = (date, timeZone) => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value;
  return { day: get('day'), month: get('month'), hour: get('hour'), minute: get('minute') };
};

/** "02 Dec 14:05" in the given IANA zone, or '' for an invalid date. */
export const formatZoned = (date, timeZone) => {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  const { day, month, hour, minute } = partsOf(date, timeZone);
  return `${day} ${month} ${hour}:${minute}`;
};

export const formatTvt = (date) => {
  const text = formatZoned(date, LOCAL_TIME_ZONE);
  return text ? `${text} ${LOCAL_TIME_LABEL}` : '';
};

export const formatUtc = (date) => {
  const text = formatZoned(date, 'UTC');
  return text ? `${text} UTC` : '';
};

/** "45 min ago", "3 h ago", "2 d 3 h ago"; null if invalid or in the future. */
export const formatAge = (date, now = new Date()) => {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60000);
  if (minutes < 0) return null;
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  const rem = hours % 24;
  return rem ? `${days} d ${rem} h ago` : `${days} d ago`;
};
