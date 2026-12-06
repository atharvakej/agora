import type { EventFilters, StatusFilter } from '@/lib/filter/facets';
import { STATUS_FILTER_LABELS, STATUS_FILTERS } from '@/lib/filter/facets';
import type { EventFormat, EventType, Region } from '@/lib/schema/enums';
import { EVENT_FORMAT_LABELS, EVENT_TYPE_LABELS, REGION_LABELS } from '@/lib/schema/enums';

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
      <legend className="mb-2 text-sm font-semibold text-stone-800">{legend}</legend>
      <div className="flex flex-col gap-1.5">
        {options.map((option) => (
          <label key={option.value} className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              className="size-4 accent-stone-800"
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
  return (
    <div className="flex flex-col gap-6">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-stone-800">Show</legend>
        <div className="grid grid-cols-2 gap-1.5">
          {STATUS_FILTERS.map((status: StatusFilter) => (
            <label
              key={status}
              className={`cursor-pointer rounded-md border px-2.5 py-1.5 text-center text-sm ${
                filters.status === status
                  ? 'border-stone-800 bg-stone-800 text-white'
                  : 'border-stone-300 bg-white text-stone-700 hover:border-stone-500'
              }`}
            >
              <input
                type="radio"
                name="status"
                className="sr-only"
                checked={filters.status === status}
                onChange={() => onChange({ status })}
              />
              {STATUS_FILTER_LABELS[status]}
            </label>
          ))}
        </div>
      </fieldset>

      {options.disciplines.length > 1 && (
        <label className="flex flex-col gap-2 text-sm font-semibold text-stone-800">
          Discipline
          <select
            className="rounded-md border border-stone-300 bg-white px-2 py-1.5 font-normal"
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
        </label>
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
