import AuthGate from '@/components/AuthGate';

// Раздел приложения защищён: в боевом режиме требуется вход через Microsoft.
export default function InventoryLayout({ children }: { children: React.ReactNode }) {
  return <AuthGate>{children}</AuthGate>;
}
