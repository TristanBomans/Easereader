import * as React from 'react';
import { Bookmark, Search, Send, Settings, type LucideIcon } from 'lucide-react';
import { isActive, useDevices, useMyDevice, useSendAnnouncements, useSends } from './lib/data';
import { openSheet, openView, useRoute, type Sheet, type View } from './lib/route';
import { cn } from './lib/utils';
import { SavedScreen } from './screens/SavedScreen';
import { SearchScreen } from './screens/SearchScreen';
import { SentScreen } from './screens/SentScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { AccountSheet } from './sheets/AccountSheet';
import { BookSheet } from './sheets/BookSheet';
import { DeviceSheet } from './sheets/DeviceSheet';
import { PickDeviceSheet } from './sheets/PickDeviceSheet';
import { Avatar } from './ui/Avatar';
import { Toaster } from './ui/Toaster';

const TABS: { view: View; label: string; title: string; icon: LucideIcon; screen: React.ComponentType }[] = [
  { view: 'search', label: 'Search', title: 'Easereader', icon: Search, screen: SearchScreen },
  { view: 'saved', label: 'Saved', title: 'Saved', icon: Bookmark, screen: SavedScreen },
  { view: 'sent', label: 'Sent', title: 'Sent', icon: Send, screen: SentScreen },
  { view: 'settings', label: 'Settings', title: 'Settings', icon: Settings, screen: SettingsScreen },
];

function Tabs({ view, className }: { view: View; className: string }) {
  const { data: sends } = useSends();
  const working = sends?.some(isActive);
  return (
    <nav aria-label="Main" className={className}>
      {TABS.map(({ view: target, label, icon: Icon }) => {
        const current = target === view;
        return (
          <button
            key={target}
            type="button"
            aria-current={current ? 'page' : undefined}
            onClick={() => openView(target)}
            className={cn(
              'flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors duration-150 -outline-offset-4 sm:h-9 sm:flex-none sm:flex-row sm:gap-2 sm:rounded-lg sm:px-3 sm:text-sm',
              current ? 'text-fg sm:bg-elevated' : 'text-fg-3 hover:text-fg'
            )}
          >
            <span className="relative">
              <Icon aria-hidden="true" className="size-[22px] sm:size-4" strokeWidth={current ? 2.25 : 1.75} />
              {target === 'sent' && working && <span className="absolute -right-1 -top-0.5 size-2 animate-pulse rounded-full bg-accent"><span className="sr-only">Sending</span></span>}
            </span>
            {label}
          </button>
        );
      })}
    </nav>
  );
}

function DeviceSwitcher() {
  const { data: devices = [] } = useDevices();
  const mine = useMyDevice();
  if (!mine || devices.length < 2) return null;
  return (
    <button type="button" aria-label={`Sending to ${mine.name}. Change`} onClick={() => openSheet({ type: 'pick-device' })} className="-mr-1.5 flex size-11 items-center justify-center rounded-full">
      <Avatar name={mine.name} src={mine.imagePath} className="size-8 text-xs" />
    </button>
  );
}

// Keeps the last sheet mounted while it animates out.
function Sheets({ sheet }: { sheet?: Sheet }) {
  const [last, setLast] = React.useState(sheet);
  const [count, setCount] = React.useState(0);
  if (sheet && sheet !== last) {
    setLast(sheet);
    setCount(count + 1);
  }
  const open = Boolean(sheet);
  switch (last?.type) {
    case 'book': return <BookSheet key={count} group={last.group} open={open} />;
    case 'pick-device': return <PickDeviceSheet key={count} send={last.send} open={open} />;
    case 'device': return <DeviceSheet key={count} id={last.id} open={open} />;
    case 'account': return <AccountSheet key={count} id={last.id} open={open} />;
    default: return null;
  }
}

export function App() {
  const { view, sheet } = useRoute();
  useSendAnnouncements();
  const { title, screen: Screen } = TABS.find((tab) => tab.view === view) ?? TABS[0];
  return (
    <div className="min-h-dvh pb-[calc(4.5rem+env(safe-area-inset-bottom))] sm:pb-10">
      <header className="sticky top-0 z-30 bg-bg pt-safe sm:border-b sm:border-border">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-4 px-4">
          <h1 className="text-lg font-medium tracking-tight">{title}</h1>
          <Tabs view={view} className="ml-auto hidden gap-1 sm:flex" />
          <DeviceSwitcher />
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4"><Screen /></main>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg pb-safe sm:hidden">
        <Tabs view={view} className="flex" />
      </div>
      <Sheets sheet={sheet} />
      <Toaster atTop={Boolean(sheet)} />
    </div>
  );
}
