import { useEffect } from 'react';
import { useUploadStore } from '../store/uploadStore';

/**
 * Hien popup canh bao cua trinh duyet khi refresh/dong tab trong luc dang upload.
 * Neu user van thoat -> cac request dang do bi huy, server se rollback (TTL/abort).
 */
export function useBeforeUnload() {
  const phase = useUploadStore((s) => s.phase);
  useEffect(() => {
    const running = phase === 'preparing' || phase === 'uploading' || phase === 'committing';
    if (!running) return;
    const handler = (e) => {
      e.preventDefault();
      e.returnValue = 'Đang upload. Nếu thoát bây giờ, toàn bộ file đang gửi sẽ bị mất.';
      return e.returnValue;
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [phase]);
}
