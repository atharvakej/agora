import { Bookmark } from 'lucide-react';
import { cx, toggleButton, type ToggleSize } from '@/lib/ui/styles';

interface Props {
  /** Short name or title; the accessible name is always "Save <name>". */
  name: string;
  saved: boolean;
  /** Before mount, an invisible placeholder of the same size stands in for the button. */
  mounted: boolean;
  onToggle: () => void;
  /** `icon` for cards, `md` (with a visible "Save" label) for the event page. */
  size?: ToggleSize;
  /** Lets a parent find the button again, for example to restore focus. */
  eventId?: string;
}

export default function SaveButton({
  name,
  saved,
  mounted,
  onToggle,
  size = 'icon',
  eventId,
}: Props) {
  const className = toggleButton({ pressed: saved, size });
  const content = (
    <>
      <Bookmark
        aria-hidden="true"
        className={size === 'icon' ? 'size-5' : 'size-4'}
        fill={saved ? 'currentColor' : 'none'}
      />
      {size === 'md' && 'Save'}
    </>
  );

  if (!mounted) {
    return (
      <span aria-hidden="true" className={cx(className, 'invisible')}>
        {content}
      </span>
    );
  }
  return (
    <button
      type="button"
      className={className}
      aria-label={`Save ${name}`}
      aria-pressed={saved}
      data-save-button={eventId}
      onClick={onToggle}
    >
      {content}
    </button>
  );
}
