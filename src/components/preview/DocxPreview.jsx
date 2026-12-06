import { useEffect, useRef, useState } from 'react';
import { renderAsync } from 'docx-preview';
import ZoomPanView from './ZoomPanView';
import { api } from '../../lib/api';
import { ContentSkeleton } from '../ui/Skeleton';

export default function DocxPreview({ relativePath }) {
  const ref = useRef(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setLoading(true); setError('');
    if (ref.current) ref.current.innerHTML = '';
    fetch(api.fileUrl(relativePath))
      .then((r) => r.blob())
      .then((blob) => alive && ref.current && renderAsync(blob, ref.current, undefined, {
        className: 'docx', inWrapper: true, ignoreWidth: false,
      }))
      .catch((e) => alive && setError('Không đọc được file: ' + e.message))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [relativePath]);

  return (
    <div className="h-full relative bg-white">
      {loading && <div className="absolute inset-0 z-10 bg-surface"><ContentSkeleton /></div>}
      {error && <div className="p-4 text-red-500 text-sm">{error}</div>}
      <ZoomPanView className="h-full">
        <div ref={ref} className="p-2" />
      </ZoomPanView>
    </div>
  );
}
