import type { ReactNode } from 'react';
import { ChevronRight, Mail, Moon, Plus, Sun } from 'lucide-react';
import { useAccounts, useDevices, useMyDevice } from '../lib/data';
import { openSheet } from '../lib/route';
import { setTheme, useTheme } from '../lib/theme';
import { cn } from '../lib/utils';
import { Avatar } from '../ui/Avatar';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-7">
      <h2 className="mb-2 px-1 text-[13px] text-fg-2">{title}</h2>
      <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">{children}</div>
    </section>
  );
}

function Row({ icon, title, detail, badge, onClick }: { icon: ReactNode; title: string; detail?: string; badge?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors duration-150 -outline-offset-2 hover:bg-hover">
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px]">{title}</span>
        {detail && <span className="block truncate text-[13px] text-fg-2">{detail}</span>}
      </span>
      {badge && <span className="shrink-0 rounded-full border border-border-strong px-2 py-0.5 text-xs text-fg-2">{badge}</span>}
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-fg-3" />
    </button>
  );
}

const iconCircle = 'flex size-10 shrink-0 items-center justify-center rounded-full bg-elevated text-fg-2';

export function SettingsScreen() {
  const { data: devices = [] } = useDevices();
  const { data: accounts = [] } = useAccounts();
  const mine = useMyDevice();
  const theme = useTheme();

  return (
    <div className="pt-2 sm:pt-6">
      <Section title="Devices">
        {devices.map((device) => (
          <Row
            key={device.id}
            icon={<Avatar name={device.name} src={device.imagePath} />}
            title={device.name}
            detail={device.destEmail}
            badge={device.id === mine?.id ? 'Yours' : undefined}
            onClick={() => openSheet({ type: 'device', id: device.id })}
          />
        ))}
        <Row icon={<span className={iconCircle}><Plus className="size-[18px]" /></span>} title="Add a device" onClick={() => openSheet({ type: 'device' })} />
      </Section>

      <Section title="Email accounts that send the books">
        {accounts.map((account) => (
          <Row
            key={account.id}
            icon={<span className={iconCircle}><Mail className="size-[18px]" /></span>}
            title={account.user}
            detail={account.host}
            onClick={() => openSheet({ type: 'account', id: account.id })}
          />
        ))}
        <Row icon={<span className={iconCircle}><Plus className="size-[18px]" /></span>} title="Add an email account" onClick={() => openSheet({ type: 'account' })} />
      </Section>

      <Section title="Appearance">
        <div role="group" aria-label="Appearance" className="flex gap-1 p-1.5">
          {([['dark', 'Dark', Moon], ['light', 'Light', Sun]] as const).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              aria-pressed={theme === value}
              onClick={() => setTheme(value)}
              className={cn('flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm transition-colors duration-150', theme === value ? 'bg-elevated text-fg' : 'text-fg-2')}
            >
              <Icon aria-hidden="true" className="size-4" />{label}
            </button>
          ))}
        </div>
      </Section>
    </div>
  );
}
