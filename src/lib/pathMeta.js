// Trich xuat loai + ngay/thang/nam + lo tu relativePath
// vd: "Nhap-khau/12.2026/01.12/LG... - AWB .../ToKhai....xlsx"

const MONTH = /^(\d{2})\.(\d{4})$/;  // MM.yyyy
const DAY = /^(\d{2})\.(\d{2})$/;    // dd.MM

// Bo tien to luu tru rieng theo user (u<id>/) khi hien thi
export const displayPath = (p) => (p || '').replace(/^u\d+\//, '');

export function extractMeta(relativePath) {
  const parts = (relativePath || '').split('/').filter(Boolean);
  let month, year, day, lot;
  for (let i = 0; i < parts.length; i++) {
    const m = MONTH.exec(parts[i]);
    if (m) {
      month = m[1]; year = m[2];
      const d = DAY.exec(parts[i + 1] || '');
      if (d) day = d[1];
      lot = parts[i + 2];
      break;
    }
  }
  return {
    date: (day && month && year) ? `${day}/${month}/${year}` : null,
    monthYear: (month && year) ? `${month}/${year}` : null,
    day, month, year, lot,
  };
}
