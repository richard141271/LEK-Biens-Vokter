import { PilotGate } from '@/components/PilotGate';

export default function HoneyExchangeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <PilotGate feature="honey_exchange">
      {children}
    </PilotGate>
  );
}
