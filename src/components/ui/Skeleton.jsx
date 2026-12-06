// Cac khoi skeleton dung chung (dua tren class .skeleton trong index.css)

export function SkeletonBox({ className = '' }) {
  return <div className={`skeleton rounded-lg ${className}`} />;
}

export function SkeletonLine({ w = 'w-full', className = '' }) {
  return <div className={`skeleton rounded-md h-3.5 ${w} ${className}`} />;
}

// Skeleton cho bang to khai
export function TableSkeleton({ rows = 6 }) {
  return (
    <div className="p-4 space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <SkeletonLine w="w-1/3" />
          <SkeletonLine w="w-1/4" />
          <SkeletonLine w="w-16" />
          <div className="ml-auto flex gap-2">
            <SkeletonBox className="w-8 h-8" />
            <SkeletonBox className="w-8 h-8" />
          </div>
        </div>
      ))}
    </div>
  );
}

// Skeleton cho cay thu muc
export function TreeSkeleton({ rows = 7 }) {
  return (
    <div className="p-2 space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-2" style={{ paddingLeft: (i % 3) * 14 }}>
          <SkeletonBox className="w-4 h-4" />
          <SkeletonLine w={i % 2 ? 'w-32' : 'w-40'} />
        </div>
      ))}
    </div>
  );
}

// Skeleton cho vung preview/noi dung
export function ContentSkeleton() {
  return (
    <div className="h-full p-4 space-y-3">
      <SkeletonLine w="w-1/2" />
      <div className="flex gap-2">
        <SkeletonBox className="w-24 h-8" />
        <SkeletonBox className="w-24 h-8" />
      </div>
      <SkeletonBox className="w-full flex-1 h-[60vh]" />
    </div>
  );
}
