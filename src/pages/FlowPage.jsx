import Navbar from '../components/layout/Navbar';
import ProgressFab from '../components/upload/ProgressFab';
import DeclarationTable from '../components/table/DeclarationTable';
import { useBeforeUnload } from '../hooks/useBeforeUnload';
import { useUploadStore } from '../store/uploadStore';

export default function FlowPage({ flow }) {
  useBeforeUnload();
  const phase = useUploadStore((s) => s.phase);

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-bg">
      <Navbar />

      {/* Vung noi dung: lap day chieu cao con lai, table scroll ben trong */}
      <div className="flex-1 min-h-0 w-full px-4 sm:px-6 pt-20 pb-4 flex flex-col">
        <DeclarationTable flow={flow} reloadKey={phase === 'done' ? 'done' : 'idle'} />
      </div>

      {/* Tien trinh - goc duoi phai */}
      <div className="fixed bottom-6 right-6 z-40">
        <ProgressFab />
      </div>
    </div>
  );
}
