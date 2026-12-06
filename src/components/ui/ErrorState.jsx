import { WifiOff, RefreshCw } from 'lucide-react';
import Button from './Button';

/** Trang thai "khong lay duoc du lieu" (thay cho viec in loi do thang len UI). */
export default function ErrorState({ message = 'Không lấy được dữ liệu', onRetry, compact = false }) {
  return (
    <div className={`flex flex-col items-center justify-center text-center text-text-2 ${compact ? 'py-8' : 'py-14'}`}>
      <div className="w-12 h-12 rounded-2xl bg-red-500/10 text-red-500 grid place-items-center mb-3">
        <WifiOff size={24} />
      </div>
      <p className="font-medium text-text">Không lấy được dữ liệu</p>
      {message && <p className="text-sm mt-1 max-w-sm">{message}</p>}
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw size={15} /> Thử lại
        </Button>
      )}
    </div>
  );
}
