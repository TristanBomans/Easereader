import { Check, Plus } from 'lucide-react';
import type { Book } from '../lib/api';
import { useDevices, useMyDevice, useSendActions } from '../lib/data';
import { closeSheet, openSheet } from '../lib/route';
import { deviceIdStore } from '../lib/store';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { Sheet } from '../ui/Sheet';

export function PickDeviceSheet({ send: book, open }: { send?: Book; open: boolean }) {
  const { data: devices = [] } = useDevices();
  const mine = useMyDevice();
  const { send } = useSendActions();
  return (
    <Sheet open={open} onClose={closeSheet} title="Send my books to">
      <div className="space-y-2">
        {devices.map((device) => (
          <Button
            key={device.id}
            aria-pressed={device.id === mine?.id}
            className="h-16 w-full justify-start px-3"
            onClick={() => {
              deviceIdStore.set(device.id);
              if (book) void send(book, device);
              closeSheet();
            }}
          >
            <Avatar name={device.name} src={device.imagePath} />
            <span className="min-w-0 flex-1 text-left">
              <span className="block truncate">{device.name}</span>
              <span className="block truncate text-[13px] font-normal text-fg-2">{device.destEmail}</span>
            </span>
            {device.id === mine?.id && <Check className="size-5 text-accent" />}
          </Button>
        ))}
        <Button variant="ghost" className="w-full" onClick={() => openSheet({ type: 'device' })}><Plus className="size-[18px]" />Add a device</Button>
      </div>
    </Sheet>
  );
}
