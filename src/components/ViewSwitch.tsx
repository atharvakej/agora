import { CalendarDays, List } from 'lucide-react';
import { useId } from 'react';
import type { ExplorerView } from '@/lib/filter/query';
import { cx, segmented } from '@/lib/ui/styles';

interface Props {
  view: ExplorerView;
  onChange: (view: ExplorerView) => void;
  /** Before mount, an invisible placeholder of the same size holds the space. */
  mounted: boolean;
}

const OPTIONS = [
  { value: 'list', label: 'List', Icon: List },
  { value: 'calendar', label: 'Calendar', Icon: CalendarDays },
] as const;

/** The List | Calendar switch. The calendar needs the visitor's clock, so it waits for mount. */
export default function ViewSwitch({ view, onChange, mounted }: Props) {
  const name = useId();
  const classes = segmented({ size: 'sm' });

  if (!mounted) {
    return (
      <span aria-hidden="true" className={cx(classes.group, 'invisible')}>
        {OPTIONS.map(({ value, label, Icon }) => (
          <span key={value} className={classes.option}>
            <Icon className="size-4" />
            {label}
          </span>
        ))}
      </span>
    );
  }
  return (
    <div role="radiogroup" aria-label="View" className={classes.group}>
      {OPTIONS.map(({ value, label, Icon }) => (
        <label key={value} className={classes.option}>
          <input
            type="radio"
            name={name}
            value={value}
            className={classes.input}
            checked={view === value}
            onChange={() => onChange(value)}
          />
          <Icon aria-hidden="true" className="size-4" />
          {label}
        </label>
      ))}
    </div>
  );
}
