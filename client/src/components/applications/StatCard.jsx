import { Link } from 'react-router-dom';
import { cn } from '../../lib/format.js';

/** `wide` makes the card two columns wide with a bigger number, for the headline figure. */
export function StatCard({ label, value, icon: Icon, tone = 'text-brand-600 bg-brand-50 dark:bg-brand-500/10 dark:text-brand-400', to, sub, wide }) {
  const body = (
    <div className={cn('card group h-full p-4 transition', wide && 'border-brand-200 dark:border-brand-500/30',
      to && 'hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-pop dark:hover:border-brand-500/40')}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-muted">{label}</span>
        {Icon && <span className={cn('rounded-md p-1.5', tone)}><Icon className="h-3.5 w-3.5" /></span>}
      </div>
      <div className={cn('mt-2 font-semibold tabular-nums tracking-tight', wide ? 'text-3xl text-brand-700 dark:text-brand-300' : 'text-2xl')}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
  const span = wide ? 'col-span-2' : undefined;
  return to ? <Link to={to} className={span}>{body}</Link> : (span ? <div className={span}>{body}</div> : body);
}
