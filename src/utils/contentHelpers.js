export const normalizeText = (text) => {
  return (text || '')
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '');
};

export const formatDate = (dateString) => {
  if (!dateString) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    const [year, month, day] = dateString.split('-');
    return `${day}-${month}-${year}`;
  }
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}-${month}-${date.getFullYear()}`;
};

export const parseEpisodeNumbers = (input) => {
  if (!input || !input.toString().trim()) return [];
  const seen = new Set();
  const result = [];
  const tokens = input
    .toString()
    .split(/[\n,]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  tokens.forEach((token) => {
    const rangeMatch = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = parseInt(rangeMatch[1], 10);
      const end = parseInt(rangeMatch[2], 10);
      const step = start <= end ? 1 : -1;
      const count = Math.abs(end - start) + 1;
      if (count <= 500) {
        for (let i = 0, n = start; i < count; i++, n += step) {
          if (!seen.has(n)) {
            seen.add(n);
            result.push(n);
          }
        }
      }
      return;
    }

    const singleMatch = token.match(/^\d+$/);
    if (singleMatch) {
      const num = parseInt(token, 10);
      if (!seen.has(num)) {
        seen.add(num);
        result.push(num);
      }
    }
  });

  return result;
};

export const parseDurationsList = (input) => {
  if (input === undefined || input === null) return [];
  return input
    .toString()
    .split(/[\n,]+/)
    .map((d) => d.trim())
    .filter(Boolean);
};

export const getImageDimensions = (file) => {
  return new Promise((resolve) => {
    const img = new window.Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      resolve({ width: null, height: null });
      URL.revokeObjectURL(url);
    };
    img.src = url;
  });
};

export const parseCSV = (text) => {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (char === '\n' || char === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
};

export const LANGUAGE_OPTIONS = ['Hindi', 'Bengali', 'English'];

export const GENRE_OPTIONS = [
  'Action', 'Biography', 'Comedy', 'Cricket', 'Crime', 'Documentary', 'Drama',
  'Education', 'Family', 'Fantasy', 'Fiction', 'Food', 'Historical', 'History',
  'Infotainment', 'Inspiration', 'Investigation', 'Kids', 'Kids & Family',
  'Murder', 'Musical', 'Mystery', 'Non Fiction', 'Romance', 'Sad', 'Sci-Fi',
  'Short Film', 'Social', 'Sports', 'Suspense', 'Thriller', 'War'
];

export const rowsToCSVString = (rows, headers, dataKeys) => {
  const csvRows = [headers.join(',')];
  rows.forEach((row) => {
    const values = dataKeys.map((key) => {
      const val = (row[key] ?? '').toString().replace(/"/g, '""');
      return `"${val}"`;
    });
    csvRows.push(values.join(','));
  });
  return csvRows.join('\n');
};

export const exportRowsToCSV = (rows, headers, dataKeys, filePrefix = 'content_bulk_') => {
  if (!rows || rows.length === 0) {
    alert('No data to export');
    return;
  }

  const csvString = rowsToCSVString(rows, headers, dataKeys);
  const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filePrefix}${Date.now()}.csv`;
  a.click();
  window.URL.revokeObjectURL(url);
};

export const exportRowsToXLS = (rows, headers, dataKeys, filePrefix = 'content_bulk_') => {
  if (!rows || rows.length === 0) {
    alert('No data to export');
    return;
  }

  let xml =
    '<?xml version="1.0"?>\n' +
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n' +
    '<Worksheet ss:Name="Content">\n<Table>\n<Row>\n';
  headers.forEach((h) => {
    xml += `<Cell><Data ss:Type="String">${h}</Data></Cell>`;
  });
  xml += '</Row>\n';
  rows.forEach((row) => {
    xml += '<Row>';
    dataKeys.forEach((key) => {
      const v = (row[key] ?? '')
        .toString()
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      xml += `<Cell><Data ss:Type="String">${v}</Data></Cell>`;
    });
    xml += '</Row>\n';
  });
  xml += '</Table></Worksheet></Workbook>';

  const blob = new Blob([xml], { type: 'application/vnd.ms-excel' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filePrefix}${Date.now()}.xls`;
  a.click();
  window.URL.revokeObjectURL(url);
};
