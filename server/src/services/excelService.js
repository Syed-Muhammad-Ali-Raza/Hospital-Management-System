import ExcelJS from 'exceljs';

export async function sendExcel(res, { title, columns, rows, filename = 'report.xlsx', meta = [] }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Syed Medical Core';
  workbook.created = new Date();
  const sheet = workbook.addWorksheet(title.slice(0, 31));

  const columnCount = columns.length;
  sheet.mergeCells(1, 1, 1, columnCount);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = { bold: true, size: 16, color: { argb: 'FF0F172A' } };
  titleCell.alignment = { vertical: 'middle' };
  sheet.getRow(1).height = 30;

  let rowOffset = 2;
  for (const line of meta) {
    sheet.mergeCells(rowOffset, 1, rowOffset, columnCount);
    const cell = sheet.getCell(rowOffset, 1);
    cell.value = line;
    cell.font = { size: 9, color: { argb: 'FF64748B' } };
    rowOffset += 1;
  }
  rowOffset += 1;

  const header = sheet.getRow(rowOffset);
  columns.forEach((column, index) => {
    const cell = header.getCell(index + 1);
    cell.value = column.label;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF047764' } };
    cell.alignment = { vertical: 'middle' };
  });
  header.height = 22;

  rows.forEach((row) => {
    const dataRow = sheet.addRow(row);
    dataRow.font = { size: 9 };
    dataRow.alignment = { vertical: 'middle', wrapText: false };
  });

  columns.forEach((column, index) => {
    const maxLength = Math.max(
      String(column.label).length,
      ...rows.map((row) => String(row[index] ?? '').length),
    );
    sheet.getColumn(index + 1).width = Math.min(42, Math.max(10, maxLength + 3));
  });
  sheet.autoFilter = {
    from: { row: rowOffset, column: 1 },
    to: { row: rowOffset + rows.length, column: columnCount },
  };
  sheet.views = [{ state: 'frozen', ySplit: rowOffset }];

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename.replace(/[^a-z0-9._-]/gi, '-')}"`);
  await workbook.xlsx.write(res);
  res.end();
}
