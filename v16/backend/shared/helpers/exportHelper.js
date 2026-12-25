import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

export const FORMATOS_EXPORTACION = new Set(['csv', 'xlsx', 'pdf']);
export const EXPORT_MAX_ROWS = 10000;

export const EXPORT_MIME_TYPES = {
  csv: 'text/csv; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
};

/**
 * Valida y normaliza el parámetro `format` de exportación.
 * Si no se envía, usa 'csv' por defecto para mantener compatibilidad total.
 */
export function parseExportFormat(rawFormat) {
  if (rawFormat === undefined || rawFormat === null || String(rawFormat).trim() === '') {
    return { value: 'csv', error: null };
  }
  const normalized = String(rawFormat).trim().toLowerCase();
  if (!FORMATOS_EXPORTACION.has(normalized)) {
    return {
      value: null,
      error: 'El parámetro "format" debe ser uno de: csv, xlsx, pdf.',
    };
  }
  return { value: normalized, error: null };
}

/**
 * Neutraliza posibles inyecciones de fórmulas en hojas de cálculo (CSV / Excel).
 * Los números, booleanos y nulos no se alteran para preservar tipos numéricos en .xlsx.
 */
export function sanitizeSpreadsheetCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

/**
 * Escapa un valor para formato CSV estándar (RFC 4180) y neutraliza fórmulas.
 */
export function escapeCsvCell(value) {
  const safe = sanitizeSpreadsheetCell(value);
  if (safe === null || safe === undefined) return '';
  const str = String(safe);
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Genera un Buffer CSV UTF-8 con BOM (\uFEFF) para correcta apertura en Excel.
 */
export function buildCsvBuffer(headers, rows) {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  const csvContent = '\uFEFF' + lines.join('\r\n');
  return Buffer.from(csvContent, 'utf8');
}

/**
 * Genera un archivo Excel (.xlsx) nativo con encabezados en negrita, autofiltro,
 * fila congelada y sanitización contra inyección de fórmulas.
 */
export async function buildExcelBuffer({ sheetName, columns, rows }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Aceros AZA — Sistema de Trazabilidad del Trefilado';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = columns.map((col) => ({
    header: col.header,
    key: col.key,
    width: col.width || 18,
  }));

  const headerRow = sheet.getRow(1);
  headerRow.height = 22;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E293B' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      bottom: { style: 'thin', color: { argb: 'FFEA580C' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF334155' } },
    };
  });

  for (const rowObj of rows) {
    const safeRow = {};
    for (const col of columns) {
      safeRow[col.key] = sanitizeSpreadsheetCell(rowObj[col.key]);
    }
    const added = sheet.addRow(safeRow);
    added.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colDef = columns[colNumber - 1];
      cell.font = { size: 9.5, color: { argb: 'FF0F172A' } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: colDef?.align || 'left',
        wrapText: Boolean(colDef?.wrapText),
      };
      cell.border = {
        bottom: { style: 'hair', color: { argb: 'FFCBD5E1' } },
      };
    });
  }

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, rows.length + 1), column: columns.length },
  };

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * Genera un informe PDF paginado en formato A4 horizontal con encabezado corporativo,
 * filtros aplicados, tabla auto-paginada y pie de página numerado ("Página X de Y").
 */
export function buildPdfBuffer({
  title,
  subtitle = 'Sistema Web de Monitoreo y Trazabilidad del Trefilado',
  filtrosResumen = [],
  columns,
  rows,
  note = '',
}) {
  return new Promise((resolve, reject) => {
    try {
      const margin = 32;
      const footerSpace = 28;
      const doc = new PDFDocument({
        size: 'A4',
        layout: 'landscape',
        margin,
        bufferPages: true,
        info: {
          Title: title,
          Author: 'Aceros AZA — Sistema de Trazabilidad del Trefilado',
        },
      });

      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageWidth = doc.page.width;
      const pageHeight = doc.page.height;
      const usableWidth = pageWidth - margin * 2;
      const maxY = pageHeight - margin - footerSpace;

      // Escalar anchos relativos de columna al ancho disponible de la página
      const totalWeight = columns.reduce((acc, col) => acc + (col.pdfWidth || col.width || 12), 0);
      const colWidths = columns.map((col) => ((col.pdfWidth || col.width || 12) / totalWeight) * usableWidth);

      const drawDocumentHeader = () => {
        const startY = margin;

        // Franja superior de acento corporativo
        doc.rect(margin, startY, usableWidth, 4).fill('#EA580C');

        doc
          .fillColor('#0F172A')
          .font('Helvetica-Bold')
          .fontSize(15)
          .text(title, margin, startY + 12, { width: usableWidth * 0.72 });

        doc
          .fillColor('#475569')
          .font('Helvetica')
          .fontSize(8.5)
          .text(subtitle, margin, startY + 31, { width: usableWidth * 0.72 });

        const fechaTexto = `Generado: ${new Date().toLocaleString('es-CL')}`;
        doc
          .fillColor('#475569')
          .font('Helvetica')
          .fontSize(8)
          .text(fechaTexto, margin + usableWidth * 0.72, startY + 14, {
            width: usableWidth * 0.28,
            align: 'right',
          });

        doc
          .fillColor('#0F172A')
          .font('Helvetica-Bold')
          .fontSize(8)
          .text(`Registros: ${rows.length}`, margin + usableWidth * 0.72, startY + 27, {
            width: usableWidth * 0.28,
            align: 'right',
          });

        let infoY = startY + 48;

        const filtrosText =
          filtrosResumen.length > 0
            ? `Filtros aplicados: ${filtrosResumen.join(' | ')}`
            : 'Filtros aplicados: Ninguno (consulta completa)';

        doc
          .fillColor('#334155')
          .font('Helvetica')
          .fontSize(7.5)
          .text(filtrosText, margin, infoY, { width: usableWidth });

        infoY = doc.y + 4;

        if (note) {
          doc
            .fillColor('#B45309')
            .font('Helvetica-Bold')
            .fontSize(7.5)
            .text(note, margin, infoY, { width: usableWidth });
          infoY = doc.y + 4;
        }

        return infoY + 4;
      };

      const drawTableHeader = (y) => {
        const headerHeight = 20;
        doc.rect(margin, y, usableWidth, headerHeight).fill('#1E293B');

        let x = margin;
        doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(7.5);
        for (let i = 0; i < columns.length; i++) {
          doc.text(columns[i].header, x + 4, y + 6, {
            width: Math.max(10, colWidths[i] - 8),
            align: columns[i].align || 'left',
            ellipsis: true,
            lineBreak: false,
          });
          x += colWidths[i];
        }
        return y + headerHeight;
      };

      let cursorY = drawDocumentHeader();
      cursorY = drawTableHeader(cursorY);

      if (rows.length === 0) {
        doc
          .fillColor('#64748B')
          .font('Helvetica')
          .fontSize(8.5)
          .text('No se encontraron registros para los filtros seleccionados.', margin, cursorY + 14, {
            width: usableWidth,
            align: 'center',
          });
      } else {
        const padX = 4;
        const padY = 4;
        const minRowHeight = 16;

        for (let r = 0; r < rows.length; r++) {
          const rowObj = rows[r];
          doc.font('Helvetica').fontSize(7);

          // Calcular altura de la fila según el contenido más largo con ajuste de línea
          let rowHeight = minRowHeight;
          const cellTexts = [];
          for (let i = 0; i < columns.length; i++) {
            const col = columns[i];
            const rawVal = rowObj[col.key];
            const text = rawVal === null || rawVal === undefined ? '' : String(rawVal);
            cellTexts.push(text);

            const innerWidth = Math.max(8, colWidths[i] - padX * 2);
            const h = doc.heightOfString(text, { width: innerWidth, lineGap: 0.5 });
            if (h + padY * 2 > rowHeight) {
              rowHeight = Math.min(72, Math.ceil(h + padY * 2));
            }
          }

          if (cursorY + rowHeight > maxY) {
            doc.addPage();
            cursorY = drawTableHeader(margin);
          }

          if (r % 2 === 1) {
            doc.rect(margin, cursorY, usableWidth, rowHeight).fill('#F8FAFC');
          }

          doc
            .moveTo(margin, cursorY + rowHeight)
            .lineTo(margin + usableWidth, cursorY + rowHeight)
            .lineWidth(0.4)
            .strokeColor('#E2E8F0')
            .stroke();

          let x = margin;
          doc.fillColor('#0F172A').font('Helvetica').fontSize(7);
          for (let i = 0; i < columns.length; i++) {
            const col = columns[i];
            doc.text(cellTexts[i], x + padX, cursorY + padY, {
              width: Math.max(8, colWidths[i] - padX * 2),
              height: rowHeight - padY * 2,
              align: col.align || 'left',
              ellipsis: true,
              lineGap: 0.5,
            });
            x += colWidths[i];
          }

          cursorY += rowHeight;
        }
      }

      // Pie de página con numeración en todas las páginas generadas
      const range = doc.bufferedPageRange();
      const totalPages = range.count;
      for (let i = 0; i < totalPages; i++) {
        doc.switchToPage(range.start + i);
        const footerY = pageHeight - margin - 14;

        doc
          .moveTo(margin, footerY - 5)
          .lineTo(margin + usableWidth, footerY - 5)
          .lineWidth(0.5)
          .strokeColor('#CBD5E1')
          .stroke();

        doc
          .fillColor('#64748B')
          .font('Helvetica')
          .fontSize(7.5)
          .text(
            'Aceros AZA — Informe generado automáticamente por el Sistema de Trazabilidad',
            margin,
            footerY,
            { width: usableWidth * 0.7, align: 'left', lineBreak: false }
          );

        doc.text(`Página ${i + 1} de ${totalPages}`, margin + usableWidth * 0.7, footerY, {
          width: usableWidth * 0.3,
          align: 'right',
          lineBreak: false,
        });
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Envía el archivo exportado con las cabeceras Content-Type y Content-Disposition correctas.
 */
export function sendExportResponse(res, { format, baseFilename, buffer, truncated = false, totalRows = 0 }) {
  const mime = EXPORT_MIME_TYPES[format] || EXPORT_MIME_TYPES.csv;
  const filename = `${baseFilename}.${format}`;

  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('X-Export-Total-Rows', String(totalRows));
  if (truncated) {
    res.setHeader('X-Export-Truncated', 'true');
  }
  res.status(200).send(buffer);
}
