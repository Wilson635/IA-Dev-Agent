import { Activity, Edit, AlertCircle, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { HealthStatus } from '@/hooks/use-agent';
import { SidebarTrigger } from '@/components/ui/sidebar';

interface HeaderProps {
  health: HealthStatus | null;
  error: string | null;
  onNew: () => void;
  hasSidebar: boolean;
}

export function Header({ health, error, onNew, hasSidebar }: HeaderProps) {
  const isError = !!error || (health && !health.llm_configured);
  const isConnecting = !health && !error;
  const isOnline = health && health.status === 'ok' && health.llm_configured && !error;

  return (
    <header className="flex items-center justify-between px-3 h-14 border-b border-border/50 bg-background/95 backdrop-blur z-10 sticky top-0 shrink-0">
      
      {/* Left: Sidebar Trigger & Identity */}
      <div className="flex items-center gap-1">
        {hasSidebar && <SidebarTrigger className="text-muted-foreground hover:text-foreground" />}
        <div className="flex items-center gap-2 px-2">
          <span className="font-semibold text-foreground tracking-tight">
            ArchiTech
          </span>
          <span className="px-2 py-0.5 rounded-full bg-secondary text-secondary-foreground text-[10px] font-medium hidden sm:inline-block">
            MES / Industrie 4.0
          </span>
        </div>
      </div>

      {/* Right: Status Indicators & Actions */}
      <div className="flex items-center gap-3">
        
        {/* Status Message */}
        <div className="flex items-center text-xs font-medium">
          {isConnecting && (
            <span className="text-muted-foreground flex items-center gap-1.5 bg-muted/50 px-2 py-1.5 rounded-md">
              <Activity className="w-3.5 h-3.5 animate-spin" />
              <span className="hidden sm:inline">Connexion...</span>
            </span>
          )}
          
          {isError && (
            <span className="text-destructive flex items-center gap-1.5 bg-destructive/10 px-2 py-1.5 rounded-md">
              <AlertCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Non configuré</span>
            </span>
          )}

          {isOnline && (
            <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 bg-emerald-500/10 px-2 py-1.5 rounded-md">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Prêt</span>
            </span>
          )}
        </div>

        {!hasSidebar && (
          <button
            onClick={onNew}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Edit className="w-4 h-4" />
            <span className="hidden sm:inline">Nouveau</span>
          </button>
        )}
      </div>
    </header>
  );
}
