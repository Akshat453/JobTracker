import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Eye, EyeOff, KeyRound, Lock, LockOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { vaultApi } from '../../api/endpoints.js';
import { errorMessage } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import { Card, Button, Input } from '../ui/index.js';
import { timeAgo } from '../../lib/format.js';

/**
 * Saved job-board passwords. Stored encrypted on the server; this page only holds them in memory after
 * you unlock with your account password, and forgets them when the unlock runs out, on Lock, or when
 * you leave the page.
 */
async function copyExact(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const ta = Object.assign(document.createElement('textarea'), { value: text });
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

function PasswordInput({ value, onChange, placeholder, autoFocus, label, autoComplete = 'new-password' }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative min-w-0 flex-1">
      <Input type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        autoFocus={autoFocus} aria-label={label} autoComplete={autoComplete} spellCheck={false} maxLength={200} className="pr-9" />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}
        className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted hover:text-fg">
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

export function PasswordVaultCard() {
  const toast = useToast();
  const [state, setState] = useState(null); // { configured, entries }
  const [unlocked, setUnlocked] = useState(null); // { token, secrets: {id: secret}, until }
  const [prompt, setPrompt] = useState(null); // { then: fn } while asking for the account password
  const [accountPw, setAccountPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState({});
  const [copied, setCopied] = useState(null);
  const [form, setForm] = useState(null); // { id?, label, secret }
  const timer = useRef(null);

  const load = () => vaultApi.get().then(setState).catch((e) => toast.error(errorMessage(e)));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const lock = () => { setUnlocked(null); setShown({}); setForm(null); clearTimeout(timer.current); };
  useEffect(() => () => clearTimeout(timer.current), []);

  const doUnlock = async (e) => {
    e?.preventDefault();
    setBusy(true);
    try {
      const res = await vaultApi.unlock(accountPw);
      const secrets = Object.fromEntries(res.secrets.map((s) => [s._id, s.secret]));
      setUnlocked({ token: res.token, secrets });
      clearTimeout(timer.current);
      timer.current = setTimeout(() => { lock(); toast.info?.('Saved passwords locked again'); }, res.expiresInMinutes * 60_000);
      const then = prompt?.then;
      setPrompt(null); setAccountPw('');
      then?.({ token: res.token, secrets });
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  /** Runs `fn` now if unlocked, otherwise after the account password is entered. */
  const needUnlock = (fn) => (unlocked ? fn(unlocked) : setPrompt({ then: fn }));

  const copy = (entry) => needUnlock(async ({ token, secrets }) => {
    const secret = secrets[entry._id];
    if (!secret) return toast.error("This password can't be read. Edit it and save it again.");
    if (!(await copyExact(secret))) return toast.error('Copy failed');
    setCopied(entry._id); setTimeout(() => setCopied(null), 1500);
    vaultApi.copied(entry._id, token).catch(() => {});
    return toast.success(`Copied "${entry.label}"`);
  });

  const saveForm = async () => {
    const token = unlocked?.token;
    setBusy(true);
    try {
      const body = form.id ? { label: form.label, ...(form.secret ? { secret: form.secret } : {}) } : { label: form.label, secret: form.secret };
      const res = form.id ? await vaultApi.update(form.id, body, token) : await vaultApi.add(body, token);
      setState((s) => ({ ...s, entries: res.entries }));
      // Keep the in-memory copy current (trimmed the same way the server does).
      const id = form.id || res.entries[res.entries.length - 1]._id;
      if (form.secret) setUnlocked((u) => ({ ...u, secrets: { ...u.secrets, [id]: form.secret.trim() } }));
      setForm(null);
      toast.success('Password saved');
    } catch (e) {
      if (e.response?.status === 403) { lock(); toast.error('Unlock again to save'); } else toast.error(errorMessage(e));
    } finally { setBusy(false); }
  };
  const remove = (entry) => needUnlock(async ({ token }) => {
    if (!window.confirm(`Delete the saved password "${entry.label}"?`)) return;
    try { const res = await vaultApi.remove(entry._id, token); setState((s) => ({ ...s, entries: res.entries })); toast.success('Deleted'); } catch (e) { toast.error(errorMessage(e)); }
  });

  if (!state) return null;
  const entries = state.entries || [];
  const title = <span className="inline-flex items-center gap-2"><KeyRound className="h-4 w-4 text-muted" />Job board passwords</span>;
  if (!state.configured) {
    return <Card className="mb-6" title={title}><p className="text-sm text-muted">Saved passwords aren't set up on this server yet (the site owner needs to add VAULT_KEY).</p></Card>;
  }

  return (
    <Card className="mb-6" title={title}
      description="Stored encrypted. Unlock with your Job Tracker password to copy; it locks again after 10 minutes."
      actions={unlocked
        ? <Button size="sm" variant="ghost" icon={Lock} onClick={lock}>Lock</Button>
        : entries.length ? <Button size="sm" variant="secondary" icon={LockOpen} onClick={() => setPrompt({})}>Unlock</Button> : null}
      bodyClassName="space-y-3">
      {prompt && !unlocked && (
        <form onSubmit={doUnlock} className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-subtle/50 p-3">
          <p className="w-full text-sm">
            <span className="font-medium">Step 1: confirm it's you.</span> Enter the password you use to <span className="font-medium">log in to Job Tracker</span>
            {' '}(not your job-board password). {entries.length ? '' : "You'll type the job-board password in the next step."}
          </p>
          <PasswordInput value={accountPw} onChange={setAccountPw} autoFocus label="Account password" placeholder="Your Job Tracker login password" autoComplete="current-password" />
          <Button type="submit" size="sm" loading={busy} disabled={!accountPw}>Unlock</Button>
          <Button size="sm" variant="ghost" onClick={() => { setPrompt(null); setAccountPw(''); }}>Cancel</Button>
        </form>
      )}

      {entries.map((e) => {
        const secret = unlocked?.secrets[e._id];
        const editing = form?.id === e._id;
        if (editing) return null;
        return (
          <div key={e._id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border px-3 py-2.5">
            <div className="min-w-0 flex-1 basis-40">
              <p className="truncate text-sm font-medium">{e.label}</p>
              <p className="truncate font-mono text-sm text-muted">{unlocked && shown[e._id] ? secret ?? 'Cannot be read' : '••••••••••'}</p>
              {e.lastCopiedAt && <p className="text-xs text-muted">Last copied {timeAgo(e.lastCopiedAt)}</p>}
            </div>
            <Button size="sm" icon={copied === e._id ? Check : Copy} onClick={() => copy(e)}>{copied === e._id ? 'Copied' : 'Copy'}</Button>
            {unlocked && (
              <>
                <Button size="sm" variant="ghost" icon={shown[e._id] ? EyeOff : Eye} onClick={() => setShown((s) => ({ ...s, [e._id]: !s[e._id] }))}
                  aria-label={shown[e._id] ? `Hide ${e.label}` : `Show ${e.label}`} />
                <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setForm({ id: e._id, label: e.label, secret: '' })} aria-label={`Edit ${e.label}`} />
                <Button size="sm" variant="ghost" icon={Trash2} className="text-red-600 dark:text-red-400" onClick={() => remove(e)} aria-label={`Delete ${e.label}`} />
              </>
            )}
          </div>
        );
      })}

      {form ? (
        <div className="space-y-2 rounded-lg border border-border p-3">
          <Input value={form.label} maxLength={60} onChange={(ev) => setForm({ ...form, label: ev.target.value })} aria-label="Name" placeholder="Name, e.g. Job boards" />
          {!form.id && <p className="text-sm"><span className="font-medium">Step 2:</span> type the password you use on the job boards, then Save.</p>}
          <PasswordInput value={form.secret} onChange={(v) => setForm({ ...form, secret: v })} label="Password"
            placeholder={form.id ? 'New password (leave empty to keep the current one)' : 'Your job-board password'} autoFocus />
          <p className="text-xs text-muted">Spaces before or after it are removed, so Copy gives exactly the password.</p>
          <div className="flex gap-2">
            <Button size="sm" icon={Check} loading={busy} disabled={!form.label.trim() || (!form.id && !form.secret.trim())} onClick={saveForm}>Save</Button>
            <Button size="sm" variant="ghost" onClick={() => setForm(null)}>Cancel</Button>
          </div>
        </div>
      ) : (
        entries.length < 10 && (
          <Button size="sm" variant={entries.length ? 'ghost' : 'secondary'} icon={Plus}
            onClick={() => needUnlock(() => setForm({ label: entries.length ? '' : 'Job boards', secret: '' }))}>
            {entries.length ? 'Add another' : 'Save your job board password'}
          </Button>
        )
      )}
    </Card>
  );
}
