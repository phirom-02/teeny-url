import { useField, useForm, useStore } from '@tanstack/react-form';
import { useNavigate } from '@tanstack/react-router';
import { Check } from 'lucide-react';
import type { ChangeEvent, FormEvent, MouseEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import CopyButton from '@/components/CopyButton';
import RecentLinkItem, { type LinkActionState } from '@/components/RecentLinkItem';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createLink, deleteLink, getLink, listLinks, updateLink } from '@/lib/api';
import { formatNumber, withoutScheme } from '@/lib/format';
import { shortenFormSchema } from '@/lib/schemas';
import type { CreateLinkBody, Link, Me, ValidationIssue } from '@/lib/types';

const RECENT_LIMIT = 5;
const CLICK_SYNC_DELAY_MS = 1_000;

const firstError = (errors: unknown[]): string | null => {
  for (const err of errors) {
    if (typeof err === 'string' && err) return err;
    if (
      typeof err === 'object' &&
      err !== null &&
      'message' in err &&
      typeof err.message === 'string'
    ) {
      return err.message;
    }
  }
  return null;
};

const selectIsSubmitting = (state: { isSubmitting: boolean }): boolean => {
  return state.isSubmitting;
};

type FieldErrors = { url?: string; alias?: string };

const mapValidationIssues = (
  issues: ValidationIssue[] = [],
): {
  errors: FieldErrors;
  other: string[];
} => {
  const errors: FieldErrors = {};
  const other: string[] = [];
  for (const { path, message } of issues) {
    if (path === 'url' || path === 'alias') errors[path] ??= message;
    else other.push(message);
  }
  return { errors, other };
};

interface RecentState {
  links: Link[];
  total: number;
  error: string | null;
}

interface HomePageProps {
  initialRecent: RecentState;
  onSignedOut: (user: Me | null) => void;
}

export default function HomePage({ initialRecent, onSignedOut }: HomePageProps) {
  const navigate = useNavigate();
  const urlInputRef = useRef<HTMLInputElement>(null);
  const aliasInputRef = useRef<HTMLInputElement>(null);
  const isMountedRef = useRef(true);
  const syncTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const clickSeqRef = useRef<Map<string, number>>(new Map());

  const [created, setCreated] = useState<Link | null>(null);
  const [recent, setRecent] = useState<RecentState>(initialRecent);
  const [serverErrors, setServerErrors] = useState<FieldErrors>({});
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyCodes, setBusyCodes] = useState<Record<string, LinkActionState>>({});

  const shortHost = window.location.host;

  useEffect(() => {
    document.title = 'Shorten a link · Teeny-URL';
  }, []);

  useEffect(() => {
    setRecent(initialRecent);
  }, [initialRecent]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      for (const timer of syncTimersRef.current.values()) {
        clearTimeout(timer);
      }
      syncTimersRef.current.clear();
    };
  }, []);

  const cancelPendingClickSync = (code: string) => {
    const existing = syncTimersRef.current.get(code);
    if (existing !== undefined) {
      clearTimeout(existing);
      syncTimersRef.current.delete(code);
    }
    clickSeqRef.current.set(code, (clickSeqRef.current.get(code) ?? 0) + 1);
  };

  const setCodeBusy = (code: string, state: LinkActionState) => {
    setBusyCodes((prev) => {
      if (state === undefined) {
        const { [code]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [code]: state };
    });
  };

  const refreshRecent = async () => {
    const res = await listLinks(RECENT_LIMIT);
    if (!isMountedRef.current) return;
    if (res.ok) {
      setRecent({ links: res.data.data, total: res.data.pagination.total, error: null });
    } else if (res.status === 401) {
      onSignedOut(null);
      await navigate({ to: '/login', replace: true });
    } else {
      setRecent((prev) => ({ ...prev, error: res.error.message }));
    }
  };

  const syncClickedLink = async (code: string, seq: number) => {
    syncTimersRef.current.delete(code);
    const res = await getLink(code);
    if (!isMountedRef.current || clickSeqRef.current.get(code) !== seq) return;

    if (res.ok) {
      setRecent((prev) => ({
        ...prev,
        links: prev.links.map((item) => (item.code === code ? res.data : item)),
      }));
      setCreated((prev) => (prev && prev.code === code ? res.data : prev));
      return;
    }

    if (res.status === 401) {
      onSignedOut(null);
      await navigate({ to: '/login', replace: true });
      return;
    }

    if (res.status === 404) {
      setCreated((prev) => (prev && prev.code === code ? null : prev));
      await refreshRecent();
    }
  };

  const handleLinkClick = (code: string) => {
    const clickedAt = new Date().toISOString();
    setRecent((prev) => ({
      ...prev,
      links: prev.links.map((item) =>
        item.code === code
          ? { ...item, clickCount: item.clickCount + 1, lastClickedAt: clickedAt }
          : item,
      ),
    }));
    setCreated((prev) =>
      prev && prev.code === code
        ? { ...prev, clickCount: prev.clickCount + 1, lastClickedAt: clickedAt }
        : prev,
    );

    const existing = syncTimersRef.current.get(code);
    if (existing !== undefined) clearTimeout(existing);

    const seq = (clickSeqRef.current.get(code) ?? 0) + 1;
    clickSeqRef.current.set(code, seq);

    const timer = setTimeout(() => {
      void syncClickedLink(code, seq);
    }, CLICK_SYNC_DELAY_MS);
    syncTimersRef.current.set(code, timer);
  };

  const handleCreatedLinkClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0 || !created) return;
    handleLinkClick(created.code);
  };

  const handleCreatedLinkAuxClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 1 || !created) return;
    handleLinkClick(created.code);
  };

  const handleToggleActive = async (link: Link) => {
    setActionError(null);
    cancelPendingClickSync(link.code);
    setCodeBusy(link.code, 'toggling');
    try {
      const res = await updateLink(link.code, { isActive: !link.isActive });
      if (res.ok) {
        setRecent((prev) => ({
          ...prev,
          links: prev.links.map((item) => (item.code === link.code ? res.data : item)),
        }));
        setCreated((prev) => (prev && prev.code === link.code ? res.data : prev));
        return;
      }

      if (res.status === 401) {
        onSignedOut(null);
        await navigate({ to: '/login', replace: true });
        return;
      }

      setActionError(res.error.message);
    } finally {
      setCodeBusy(link.code, undefined);
    }
  };

  const handleDeleteLink = async (code: string) => {
    setActionError(null);
    cancelPendingClickSync(code);
    setCodeBusy(code, 'deleting');
    try {
      const res = await deleteLink(code);
      if (res.ok) {
        setCreated((prev) => (prev && prev.code === code ? null : prev));
        await refreshRecent();
        return;
      }

      if (res.status === 401) {
        onSignedOut(null);
        await navigate({ to: '/login', replace: true });
        return;
      }

      setActionError(res.error.message);
    } finally {
      setCodeBusy(code, undefined);
    }
  };

  const handleShortenSubmit = async ({ value }: { value: { url: string; alias: string } }) => {
    setServerErrors({});
    setServerMessage(null);

    const trimmedUrl = value.url.trim();
    const trimmedAlias = value.alias.trim();
    const body: CreateLinkBody = trimmedAlias
      ? { url: trimmedUrl, alias: trimmedAlias }
      : { url: trimmedUrl };

    const result = await createLink(body);
    if (result.ok) {
      setCreated(result.data);
      form.reset();
      await refreshRecent();
      return;
    }

    if (result.status === 401) {
      onSignedOut(null);
      await navigate({ to: '/login', replace: true });
      return;
    }

    if (result.status === 409) {
      setServerErrors({ alias: result.error.message });
      aliasInputRef.current?.focus();
      return;
    }

    if (result.status === 400) {
      const { errors, other } = mapValidationIssues(result.error.details);
      setServerErrors(errors);
      const msg = other.join(' ') || (errors.url || errors.alias ? null : result.error.message);
      setServerMessage(msg);
      if (errors.url) urlInputRef.current?.focus();
      else if (errors.alias) aliasInputRef.current?.focus();
      return;
    }

    setServerMessage(result.error.message);
  };

  const form = useForm({
    defaultValues: { url: '', alias: '' },
    validators: {
      onSubmit: shortenFormSchema,
    },
    onSubmit: handleShortenSubmit,
  });

  const urlField = useField({ form, name: 'url' });
  const aliasField = useField({ form, name: 'alias' });
  const isSubmitting = useStore(form.store, selectIsSubmitting);

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    event.stopPropagation();
    void form.handleSubmit();
  };

  const handleUrlChange = (event: ChangeEvent<HTMLInputElement>) => {
    setServerErrors((prev) => ({ ...prev, url: undefined }));
    urlField.handleChange(event.target.value);
  };

  const handleAliasChange = (event: ChangeEvent<HTMLInputElement>) => {
    setServerErrors((prev) => ({ ...prev, alias: undefined }));
    aliasField.handleChange(event.target.value);
  };

  const urlValidationError =
    urlField.state.meta.isTouched || form.state.submissionAttempts > 0
      ? firstError(urlField.state.meta.errors)
      : null;
  const urlErrorText = serverErrors.url ?? urlValidationError;

  const aliasValidationError =
    aliasField.state.meta.isTouched || form.state.submissionAttempts > 0
      ? firstError(aliasField.state.meta.errors)
      : null;
  const aliasErrorText = serverErrors.alias ?? aliasValidationError;

  const recentLinkItems = recent.links.map((link) => (
    <RecentLinkItem
      key={link.code}
      link={link}
      actionState={busyCodes[link.code]}
      onLinkClick={handleLinkClick}
      onToggleActive={handleToggleActive}
      onDelete={handleDeleteLink}
    />
  ));

  return (
    <div className="grid gap-8">
      <div className="grid gap-1.5">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Shorten a link</h1>
        <p className="text-muted-foreground">
          Paste a long URL, pick an alias if you like, and get a short link to share.
        </p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <form className="grid gap-5" noValidate onSubmit={handleFormSubmit}>
            <div className="grid gap-2">
              <Label htmlFor="url">Long URL</Label>
              <Input
                ref={urlInputRef}
                id="url"
                name={urlField.name}
                type="url"
                required
                autoFocus
                autoComplete="off"
                spellCheck={false}
                placeholder="https://example.com/a/very/long/path"
                value={urlField.state.value}
                onBlur={urlField.handleBlur}
                onChange={handleUrlChange}
                aria-invalid={urlErrorText ? 'true' : undefined}
                aria-describedby={urlErrorText ? 'url-error' : undefined}
              />
              <p id="url-error" className="min-h-4 text-xs text-destructive" aria-live="polite">
                {urlErrorText ?? ''}
              </p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="alias">
                Custom alias <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <div className="flex items-stretch">
                <span
                  aria-hidden="true"
                  className="inline-flex items-center rounded-l-md border border-r-0 border-input bg-muted px-3 font-mono text-sm text-muted-foreground select-none"
                >
                  {shortHost}/
                </span>
                <Input
                  ref={aliasInputRef}
                  id="alias"
                  name={aliasField.name}
                  type="text"
                  className="rounded-l-none font-mono"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={32}
                  placeholder="launch-day"
                  value={aliasField.state.value}
                  onBlur={aliasField.handleBlur}
                  onChange={handleAliasChange}
                  aria-invalid={aliasErrorText ? 'true' : undefined}
                  aria-describedby={aliasErrorText ? 'alias-hint alias-error' : 'alias-hint'}
                />
              </div>
              <p id="alias-hint" className="text-xs text-muted-foreground">
                Your link becomes{' '}
                <span className="font-mono text-foreground">{shortHost}/your-alias</span>. Use 3–32
                letters, digits, “-” or “_”, or leave it empty for a random code.
              </p>
              <p id="alias-error" className="min-h-4 text-xs text-destructive" aria-live="polite">
                {aliasErrorText ?? ''}
              </p>
            </div>

            {serverMessage && (
              <Alert variant="destructive">
                <AlertDescription>{serverMessage}</AlertDescription>
              </Alert>
            )}

            <div className="flex justify-end">
              <Button type="submit" className="w-full sm:w-auto" disabled={isSubmitting}>
                {isSubmitting ? 'Shortening…' : 'Shorten'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div aria-live="polite">
        {created && (
          <Card className={created.isActive ? 'border-success/50' : undefined}>
            <CardContent className="grid gap-3 pt-6">
              <h2
                className={
                  created.isActive
                    ? 'flex items-center gap-2 text-sm font-semibold text-success'
                    : 'flex items-center gap-2 text-sm font-semibold text-muted-foreground'
                }
              >
                {created.isActive ? (
                  <>
                    <Check className="size-4" aria-hidden="true" />
                    Your short link is ready
                  </>
                ) : (
                  <>
                    Short link is inactive
                    <Badge variant="outline" className="text-muted-foreground">
                      Inactive
                    </Badge>
                  </>
                )}
              </h2>
              <div className="flex flex-wrap items-center justify-between gap-3">
                {created.isActive ? (
                  <a
                    href={created.shortUrl}
                    target="_blank"
                    rel="external noopener noreferrer"
                    onClick={handleCreatedLinkClick}
                    onAuxClick={handleCreatedLinkAuxClick}
                    className="font-mono text-xl font-semibold text-primary hover:underline break-all"
                  >
                    {withoutScheme(created.shortUrl)}
                  </a>
                ) : (
                  <span className="font-mono text-xl font-semibold text-muted-foreground line-through break-all">
                    {withoutScheme(created.shortUrl)}
                  </span>
                )}
                <CopyButton text={created.shortUrl} />
              </div>
              <p className="flex items-center gap-2 text-sm text-muted-foreground min-w-0">
                <span aria-hidden="true">→</span>
                <span className="sr-only">Redirects to</span>
                <span className="truncate" title={created.targetUrl}>
                  {created.targetUrl}
                </span>
              </p>
            </CardContent>
          </Card>
        )}
      </div>

      <section className="grid gap-3" aria-labelledby="recent-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="recent-heading" className="text-lg font-semibold tracking-tight">
            Recent links
          </h2>
          {recent.total > recent.links.length && (
            <p className="text-xs text-muted-foreground">
              {recent.links.length} newest of {formatNumber(recent.total)}
            </p>
          )}
        </div>

        {actionError && (
          <Alert variant="destructive">
            <AlertDescription>{actionError}</AlertDescription>
          </Alert>
        )}

        {recent.error ? (
          <Alert variant="destructive">
            <AlertDescription>
              Couldn&apos;t load your recent links. {recent.error}
            </AlertDescription>
          </Alert>
        ) : recent.links.length === 0 ? (
          <Card className="border-dashed shadow-none">
            <CardContent className="py-10 text-center">
              <p className="font-semibold">No links yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Shorten your first URL above and it will show up here.
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <ul className="divide-y divide-border">{recentLinkItems}</ul>
          </Card>
        )}
      </section>
    </div>
  );
}
