import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed top-16 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-xl border border-[#E5EAF1] bg-white/95 backdrop-blur-md px-4 py-2 text-xs font-medium text-[#172033] shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
      <span>Offline mode · Reconnect to sync your safe.</span>
    </div>
  );
};
