import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/sonner';
import { StudioShell } from '@/components/editor/StudioShell';
import '@/plugins';

export function App() {
  return (
    <TooltipProvider>
      <StudioShell />
      <Toaster
        position="bottom-right"
        richColors
        duration={2200}
        visibleToasts={2}
        closeButton
      />
    </TooltipProvider>
  );
}

export default App;
