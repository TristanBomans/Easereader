import * as React from 'react';
import { Camera } from 'lucide-react';
import type { Device, EmailAccount } from '../lib/api';
import { useAccounts, useDevices, useSettingsMutation } from '../lib/data';
import { closeSheet, openSheet } from '../lib/route';
import { deviceIdStore } from '../lib/store';
import { showError } from '../lib/toast';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { DeleteButton } from '../ui/DeleteButton';
import { Field, SelectField } from '../ui/Field';
import { Sheet } from '../ui/Sheet';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function DeviceForm({ device, accounts, open }: { device?: Device; accounts: EmailAccount[]; open: boolean }) {
  const formId = React.useId();
  const [name, setName] = React.useState(device?.name ?? '');
  const [email, setEmail] = React.useState(device?.destEmail ?? '');
  const [accountId, setAccountId] = React.useState(device?.senderId ?? accounts[0]?.id ?? '');
  const [image, setImage] = React.useState<File | null>(null);
  const preview = React.useMemo(() => (image ? URL.createObjectURL(image) : null), [image]);
  React.useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const save = useSettingsMutation(device ? 'Device updated' : 'Device added', (result) => {
    // The first device set up on a phone is almost always its own.
    if (!device && !deviceIdStore.get() && result.id) deviceIdStore.set(result.id);
    closeSheet();
  });
  const remove = useSettingsMutation('Device deleted', closeSheet);
  const account = accounts.find((item) => item.id === accountId);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const body = new FormData();
    body.set('name', name.trim());
    body.set('destEmail', email.trim());
    body.set('senderId', accountId);
    if (image) body.set('image', image);
    save.mutate(
      { method: device ? 'PUT' : 'POST', path: device ? `/api/profiles/${device.id}` : '/api/profiles', body },
      { onError: (error) => showError('Could not save the device', error) }
    );
  };

  return (
    <Sheet
      open={open}
      onClose={closeSheet}
      title={device ? 'Edit device' : 'Add a device'}
      footer={
        <div className="flex gap-2">
          {device && (
            <DeleteButton
              loading={remove.isPending}
              onDelete={() => remove.mutate({ method: 'DELETE', path: `/api/profiles/${device.id}` }, { onError: (error) => showError('Could not delete the device', error) })}
            />
          )}
          <Button type="submit" form={formId} variant="primary" className="flex-1" loading={save.isPending}>{device ? 'Save' : 'Add device'}</Button>
        </div>
      }
    >
      <form id={formId} onSubmit={submit} className="space-y-4">
        <label className="mx-auto flex w-fit cursor-pointer flex-col items-center gap-2 rounded-2xl p-1 has-focus-visible:outline-2 has-focus-visible:outline-accent">
          <span className="relative">
            <Avatar name={name || '?'} src={preview ?? device?.imagePath} className="size-18 text-xl" />
            <span className="absolute -bottom-1 -right-1 flex size-7 items-center justify-center rounded-full border border-border-strong bg-elevated"><Camera aria-hidden="true" className="size-3.5" /></span>
          </span>
          <span className="sr-only">Choose a photo</span>
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file && file.size > MAX_IMAGE_BYTES) showError('Could not use this photo', new Error('Choose one smaller than 5 MB.'));
              else if (file) setImage(file);
            }}
          />
        </label>
        <Field label="Name" placeholder="Anna's Kindle" value={name} onChange={(event) => setName(event.target.value)} required autoComplete="off" />
        <Field
          label="Kindle email address" type="email" inputMode="email" autoCapitalize="none" placeholder="name@kindle.com"
          value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="off"
          hint="On your Kindle: Settings, Your Account, Send-to-Kindle Email."
        />
        <SelectField label="Send with" value={accountId} onChange={(event) => setAccountId(event.target.value)} required>
          {accounts.map((item) => <option key={item.id} value={item.id}>{item.user}</option>)}
        </SelectField>
        {account && (
          <p className="rounded-xl border border-border p-3 text-[13px] text-fg-2">
            Amazon only accepts books from addresses you approve. Add <span className="break-all text-fg">{account.user}</span> to the approved list in your Amazon account, under Personal Document Settings.
          </p>
        )}
      </form>
    </Sheet>
  );
}

export function DeviceSheet({ id, open }: { id?: string; open: boolean }) {
  const { data: devices } = useDevices();
  const { data: accounts } = useAccounts();
  const device = devices?.find((item) => item.id === id);
  if (!accounts || !devices || (id && !device)) return null;
  if (!accounts.length) {
    return (
      <Sheet open={open} onClose={closeSheet} title="First, an email account" footer={<Button variant="primary" className="w-full" onClick={() => openSheet({ type: 'account' })}>Add an email account</Button>}>
        <p className="text-fg-2">Books reach a Kindle by email, so Easereader needs an account to send them from.</p>
      </Sheet>
    );
  }
  return <DeviceForm device={device} accounts={accounts} open={open} />;
}
