import { ChevronDown } from 'lucide-react';
import { useId } from 'react';
import type { EventFilters, StatusFilter } from '@/lib/filter/facets';
import { STATUS_FILTER_LABELS, STATUS_FILTERS } from '@/lib/filter/facets';
import type { EventFormat, EventType, Region } from '@/lib/schema/enums';
import { EVENT_FORMAT_LABELS, EVENT_TYPE_LABELS, REGION_LABELS } from '@/lib/schema/enums';
import { checkbox, cx, field, segmented } from '@/lib/ui/styles';

export interface FilterOptions {
  disciplines: { id: string; name: string }[];
  subfields: { id: string; name: string }[];
  formats: EventFormat[];
  regions: Region[];
  eventTypes: EventType[];
}

interface Props {
  filters: EventFilters;
  options: FilterOptions;
  onChange: (patch: Partial<EventFilters>) => void;
}

const legendClass =
  'mb-2.5 text-xs font-semibold tracking-wide text-stone-600 uppercase dark:text-stone-400';

const toggle = <T,>(list: readonly T[], value: T): T[] =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

function CheckboxGroup<T extends string>({
  legend,
  options,
  selected,
  onToggle,
}: {
  legend: string;
  options: { value: T; label: string }[];
  selected: readonly T[];
  onToggle: (value: T) => void;
}) {
  if (options.length < 2) return null;
  return (
    <fieldset>
      <legend className={legendClass}>{legend}</legend>
      <div className="flex flex-col gap-0.5">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-start gap-2.5 rounded-md py-1 text-sm text-stone-700 transition-colors duration-150 hover:text-stone-950 dark:text-stone-300 dark:hover:text-white"
          >
            <input
              type="checkbox"
              className={cx(checkbox, 'mt-0.5')}
              checked={selected.includes(option.value)}
              onChange={() => onToggle(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function FilterPanel({ filters, options, onChange }: Props) {
  const statusName = useId();
  const disciplineId = useId();
  const status = segmented();

  return (
    <div className="flex flex-col gap-7">
      <fieldset>
        <legend className={legendClass}>Show</legend>
        <div className={status.group}>
          {STATUS_FILTERS.map((value: StatusFilter) => (
            <label key={value} className={status.option}>
              <input
                type="radio"
                name={statusName}
                value={value}
                className={status.input}
                checked={filters.status === value}
                onChange={() => onChange({ status: value })}
              />
              {STATUS_FILTER_LABELS[value]}
            </label>
          ))}
        </div>
      </fieldset>

      {options.disciplines.length > 1 && (
        <div>
          <label htmlFor={disciplineId} className={cx(legendClass, 'block')}>
            Discipline
          </label>
          <div className="relative">
            <select
              id={disciplineId}
              className={cx(field, 'h-9 w-full appearance-none pr-8 pl-3 text-sm')}
              value={filters.discipline ?? ''}
              onChange={(e) => onChange({ discipline: e.target.value || null, subfields: [] })}
            >
              <option value="">All disciplines</option>
              {options.disciplines.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-stone-500"
            />
          </div>
        </div>
      )}

      <CheckboxGroup
        legend="Subfield"
        options={options.subfields.map((s) => ({ value: s.id, label: s.name }))}
        selected={filters.subfields}
        onToggle={(value) => onChange({ subfields: toggle(filters.subfields, value) })}
      />
      <CheckboxGroup
        legend="Format"
        options={options.formats.map((f) => ({ value: f, label: EVENT_FORMAT_LABELS[f] }))}
        selected={filters.formats}
        onToggle={(value) => onChange({ formats: toggle(filters.formats, value) })}
      />
      <CheckboxGroup
        legend="Region"
        options={options.regions.map((r) => ({ value: r, label: REGION_LABELS[r] }))}
        selected={filters.regions}
        onToggle={(value) => onChange({ regions: toggle(filters.regions, value) })}
      />
      <CheckboxGroup
        legend="Event type"
        options={options.eventTypes.map((t) => ({ value: t, label: EVENT_TYPE_LABELS[t] }))}
        selected={filters.eventTypes}
        onToggle={(value) => onChange({ eventTypes: toggle(filters.eventTypes, value) })}
      />
    </div>
  );
}
