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
};

export function fieldLabel(key) {
  return FIELD_LABELS[key] || key;
}

// Xay tooltip + highlight tu ket qua reconcile
export function buildHighlights(results) {
  return (results || [])
    .filter((r) => r.tokhaiValue && r.tokhaiValue.trim())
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
        // thong tin nguon de highlight nguoc ben phai khi hover
        src: { fileName: r.sourceFileName || '', value: r.sourceValue || '', docType: r.sourceDocType || '' },
      };
    });
}
