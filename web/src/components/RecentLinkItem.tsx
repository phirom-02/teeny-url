import { Power, Trash2 } from 'lucide-react';
import type { MouseEvent } from 'react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatClicks, withoutScheme } from '@/lib/format';
import type { Link } from '@/lib/types';

export type LinkActionState = 'toggling' | 'deleting' | undefined;

interface RecentLinkItemProps {
  link: Link;
  actionState?: LinkActionState;
  onLinkClick: (code: string) => void;
  onToggleActive: (link: Link) => Promise<void>;
  onDelete: (code: string) => Promise<void>;
}

export default function RecentLinkItem({
  link,
  actionState,
  onLinkClick,
  onToggleActive,
  onDelete,
}: RecentLinkItemProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const isBusy = actionState !== undefined;
  const isToggling = actionState === 'toggling';
  const isDeleting = actionState === 'deleting';

  const handleShortLinkClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0) return;
    onLinkClick(link.code);
  };

  const handleShortLinkAuxClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 1) return;
    onLinkClick(link.code);
  };

  const handleToggleClick = () => {
    setConfirmingDelete(false);
    void onToggleActive(link);
  };

  const handleRequestDelete = () => {
    setConfirmingDelete(true);
  };

  const handleCancelDelete = () => {
    setConfirmingDelete(false);
  };

  const handleConfirmDelete = async () => {
    await onDelete(link.code);
    setConfirmingDelete(false);
  };

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:flex-nowrap sm:gap-4">
      <div className="grid min-w-0 flex-1 gap-0.5">
        <div className="flex flex-wrap items-center gap-2">
          {link.isActive ? (
            <a
              href={link.shortUrl}
              target="_blank"
              rel="external noopener noreferrer"
              onClick={handleShortLinkClick}
              onAuxClick={handleShortLinkAuxClick}
              className="font-mono font-semibold text-primary hover:underline break-all"
            >
              {withoutScheme(link.shortUrl)}
            </a>
          ) : (
            <span className="font-mono font-semibold text-muted-foreground line-through break-all">
              {withoutScheme(link.shortUrl)}
            </span>
          )}
          {!link.isActive && (
            <Badge variant="outline" className="text-muted-foreground">
              Inactive
            </Badge>
          )}
        </div>
        <span className="truncate text-sm text-muted-foreground" title={link.targetUrl}>
          <span className="sr-only">Redirects to </span>
          {link.targetUrl}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Badge
          variant="secondary"
          className="shrink-0 tabular-nums font-normal text-muted-foreground"
        >
          {formatClicks(link.clickCount)}
        </Badge>

        {confirmingDelete ? (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isBusy}
              onClick={handleConfirmDelete}
              aria-label={`Confirm delete ${link.code}`}
            >
              {isDeleting ? 'Deleting…' : 'Delete'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isBusy}
              onClick={handleCancelDelete}
            >
              Cancel
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant={link.isActive ? 'ghost' : 'outline'}
              size="sm"
              disabled={isBusy}
              onClick={handleToggleClick}
              aria-label={link.isActive ? `Deactivate ${link.code}` : `Activate ${link.code}`}
            >
              <Power className="size-3.5" aria-hidden="true" />
              {isToggling
                ? link.isActive
                  ? 'Deactivating…'
                  : 'Activating…'
                : link.isActive
                  ? 'Deactivate'
                  : 'Activate'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 text-muted-foreground hover:text-destructive"
              disabled={isBusy}
              onClick={handleRequestDelete}
              aria-label={`Delete ${link.code}`}
              title="Delete link"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}
