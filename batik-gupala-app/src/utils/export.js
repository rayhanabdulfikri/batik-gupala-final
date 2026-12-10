// Ekspor CSV / Excel (client-side). Back-End nantinya dapat menggantikan dengan endpoint /api/v1/reports/export.
import * as XLSX from 'xlsx';

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

export function exportCsv(rows, filename) {
  if (!rows.length) {
    throw new Error('Tidak ada data untuk diekspor.');
  }
  const ws = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(ws);
  download(new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' }), filename);
}

export function exportXlsx(sheets, filename) {
  const wb = XLSX.utils.book_new();
  Object.entries(sheets).forEach(([name, rows]) =>
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), name.slice(0, 31)),
  );
  XLSX.writeFile(wb, filename);
}

export const printPage = () => window.print();
