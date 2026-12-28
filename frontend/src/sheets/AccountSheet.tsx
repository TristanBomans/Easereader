import * as React from 'react';
import { sendJson, type EmailAccount } from '../lib/api';
import { useAccounts, useDevices, useSettingsMutation } from '../lib/data';
import { closeSheet, openSheet } from '../lib/route';
import { showError, showToast } from '../lib/toast';
import { Button } from '../ui/Button';
import { Chip } from '../ui/Chip';
import { DeleteButton } from '../ui/DeleteButton';
import { Field } from '../ui/Field';
import { Sheet } from '../ui/Sheet';

const PROVIDERS = [
  { label: 'Gmail', host: 'smtp.gmail.com', port: 465, secure: true, hint: 'Gmail needs an app password, not your normal one. Create it in your Google account under Security.' },
  { label: 'Outlook', host: 'smtp-mail.outlook.com', port: 587, secure: false },
  { label: 'iCloud', host: 'smtp.mail.me.com', port: 587, secure: false, hint: 'iCloud needs an app-specific password. Create it at account.apple.com.' },
  { label: 'Yahoo', host: 'smtp.mail.yahoo.com', port: 465, secure: true, hint: 'Yahoo needs an app password. Create it in your account security settings.' },
];

function AccountForm({ account, open }: { account?: EmailAccount; open: boolean }) {
  const formId = React.useId();
  const { data: devices = [] } = useDevices();
  const [user, setUser] = React.useState(account?.user ?? '');
  const [password, setPassword] = React.useState('');
  const [server, setServer] = React.useState(account ? { host: account.host, port: account.port, secure: account.secure } : { host: PROVIDERS[0].host, port: PROVIDERS[0].port, secure: PROVIDERS[0].secure });
  const [custom, setCustom] = React.useState(Boolean(account) && !PROVIDERS.some((item) => item.host === account?.host));
  const [testing, setTesting] = React.useState(false);
  const provider = custom ? undefined : PROVIDERS.find((item) => item.host === server.host);
  const linked = devices.filter((device) => device.senderId === account?.id).length;

  const save = useSettingsMutation(account ? 'Account updated' : 'Account added', () => {
    if (!account && devices.length === 0) openSheet({ type: 'device' });
    else closeSheet();
  });
  const remove = useSettingsMutation('Account deleted', closeSheet);

  const test = async () => {
    if (!account) return;
    setTesting(true);
    try {
      await sendJson('POST', `/api/senders/${account.id}/test`, { destEmail: account.user });
      showToast({ tone: 'success', title: 'Test email sent', detail: `Check the inbox of ${account.user}` });
    } catch (error) {
      showError('The test failed', error);
    } finally {
      setTesting(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={closeSheet}
      title={account ? 'Edit email account' : 'Add an email account'}
      footer={
        <div className="flex gap-2">
          {account && (
            <DeleteButton
              confirmLabel={linked ? `Also deletes ${linked} device${linked === 1 ? '' : 's'}` : undefined}
              loading={remove.isPending}
              onDelete={() => remove.mutate({ method: 'DELETE', path: `/api/senders/${account.id}` }, { onError: (error) => showError('Could not delete the account', error) })}
            />
          )}
          <Button type="submit" form={formId} variant="primary" className="flex-1" loading={save.isPending}>{account ? 'Save' : 'Add account'}</Button>
        </div>
      }
    >
      <form
        id={formId}
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(
            { method: account ? 'PUT' : 'POST', path: account ? `/api/senders/${account.id}` : '/api/senders', body: { user: user.trim(), password, ...server } },
            { onError: (error) => showError('Could not save the account', error) }
          );
        }}
      >
        <div role="group" aria-label="Provider" className="flex flex-wrap gap-2">
          {PROVIDERS.map(({ label, host, port, secure }) => (
            <Chip key={label} selected={provider?.label === label} onClick={() => { setServer({ host, port, secure }); setCustom(false); }}>{label}</Chip>
          ))}
          <Chip selected={custom} onClick={() => setCustom(true)}>Other</Chip>
        </div>
        <Field label="Email address" type="email" inputMode="email" autoCapitalize="none" value={user} onChange={(event) => setUser(event.target.value)} required autoComplete="email" />
        <Field
          label="Password" type="password" value={password} onChange={(event) => setPassword(event.target.value)}
          required={!account} autoComplete="new-password" placeholder={account ? 'Unchanged' : undefined} hint={provider?.hint}
        />
        {custom && (
          <>
            <div className="grid grid-cols-[1fr_6rem] gap-3">
              <Field label="SMTP server" autoCapitalize="none" value={server.host} onChange={(event) => setServer({ ...server, host: event.target.value.trim() })} required />
              <Field label="Port" type="number" inputMode="numeric" min={1} max={65535} value={server.port || ''} onChange={(event) => setServer({ ...server, port: Number(event.target.value) })} required />
            </div>
            <label className="flex min-h-11 items-center gap-3 text-[15px]">
              <input type="checkbox" className="size-5 accent-primary" checked={server.secure} onChange={(event) => setServer({ ...server, secure: event.target.checked })} />
              Use SSL/TLS (usually port 465)
            </label>
          </>
        )}
        {account && <Button className="w-full" loading={testing} onClick={() => void test()}>Send a test email to yourself</Button>}
      </form>
    </Sheet>
  );
}

export function AccountSheet({ id, open }: { id?: string; open: boolean }) {
  const { data: accounts } = useAccounts();
  const account = accounts?.find((item) => item.id === id);
  if (id && !account) return null;
  return <AccountForm account={account} open={open} />;
}
