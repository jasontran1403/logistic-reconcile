// Nhan hien thi cho tung field key
export const FIELD_LABELS = {
  so_van_don: 'Số vận đơn',
  diem_luu_kho: 'Địa điểm lưu kho',
  phuong_tien: 'Phương tiện vận chuyển',
  ngay_hang_den: 'Ngày hàng đến',
  so_kien: 'Số lượng (kiện)',
  tong_trong_luong: 'Tổng trọng lượng',
  so_hoa_don: 'Số hóa đơn',
  tong_tri_gia_hoa_don: 'Tổng trị giá hóa đơn',
  inco_terms: 'Điều kiện giao hàng (Inco)',
  xuat_xu: 'Xuất xứ',
  'item.ma_hs': 'Mã số hàng hóa',
  'item.part_no': 'Part number',
  'item.mo_ta': 'Mô tả hàng hóa',
  'item.so_luong': 'Số lượng (dòng)',
  'item.tri_gia': 'Trị giá hóa đơn (dòng)',
  'item.xuat_xu': 'Xuất xứ (dòng)',
};

// Field KHÔNG highlight trên tờ khai (chỉ tính kết quả, không vẽ ô):
// xuất xứ — theo yêu cầu không cần highlight bên tờ khai.
const NO_DECL_HIGHLIGHT = new Set(['xuat_xu', 'item.xuat_xu']);

export function fieldLabel(key) {
  return FIELD_LABELS[key] || key;
}

// Nhãn (đã bỏ dấu, thường) nằm NGAY TRƯỚC/CẠNH giá trị trên tờ khai.
// Dùng làm "mỏ neo" để highlight đúng ô khi giá trị ngắn/trùng (US, 2, DAP... xuất hiện nhiều nơi).
const DECL_ANCHORS = {
  so_van_don: ['so van don'],
  diem_luu_kho: ['dia diem luu kho'],
  phuong_tien: ['phuong tien van chuyen', 'phuong tien'],
  ngay_hang_den: ['ngay hang den'],
  so_kien: ['so luong', 'so kien'],
  tong_trong_luong: ['tong trong luong hang', 'tong trong luong'],
  so_hoa_don: ['so hoa don'],
  tong_tri_gia_hoa_don: ['tong tri gia hoa don'],
  inco_terms: ['tong tri gia hoa don'],
  xuat_xu: ['nuoc xuat xu', 'ma nuoc'],
};

// Xay tooltip + highlight tu ket qua reconcile
export function buildHighlights(results) {
  return (results || [])
    .filter((r) => r.tokhaiValue && r.tokhaiValue.trim())
    .filter((r) => !NO_DECL_HIGHLIGHT.has(r.fieldKey)) // không vẽ ô xuất xứ trên tờ khai
    .map((r) => {
      const label = fieldLabel(r.fieldKey);
      let tooltip;
      if (r.status === 'MATCH') {
        tooltip = `✓ Khớp — ${label}\nNguồn: ${r.sourceFileName || ''} (${r.sourceDocType || ''})\nGiá trị nguồn: ${r.sourceValue || ''}`;
      } else if (r.status === 'MISMATCH') {
        tooltip = `✗ Lệch — ${label}\nTờ khai: ${r.tokhaiValue}\nNguồn ${r.sourceFileName || ''}: ${r.sourceValue || ''}`;
      } else {
        tooltip = `⚠ Không có dữ liệu khớp — ${label}`;
      }
      return {
        value: r.tokhaiValue, status: r.status, tooltip,
        fieldKey: r.fieldKey, lineIndex: r.lineIndex,
        // tight: tờ khai -> khớp Ô chính xác (tránh "US" khớp nhầm trong "customs"/địa chỉ)
        tight: true,
        anchor: DECL_ANCHORS[r.fieldKey] || null,
        // thong tin nguon de highlight nguoc ben phai khi hover
        src: { fileName: r.sourceFileName || '', value: r.sourceValue || '', docType: r.sourceDocType || '' },
      };
    });
}
