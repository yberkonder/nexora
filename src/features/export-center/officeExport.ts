import type { NotebookPageMeta, NotebookRecord, PageElement } from '../../types/notebook';

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates a valid OOXML .docx file using JSZip (zero extra dependencies).
 */
export async function buildDocxFromSections(
  title: string,
  sections: Array<{ heading: string; paragraphs: string[] }>
): Promise<Uint8Array> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  const p = (text: string, bold = false) =>
    `<w:p><w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${escapeXml(
      text
    )}</w:t></w:r></w:p>`;

  const bodyParts: string[] = [p(title, true)];
  for (const sec of sections) {
    bodyParts.push(p(sec.heading, true));
    for (const para of sec.paragraphs) {
      for (const line of para.split(/\r?\n/)) {
        bodyParts.push(p(line));
      }
    }
  }

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${bodyParts.join('')}<w:sectPr/></w:body>
</w:document>`
  );

  return zip.generateAsync({ type: 'uint8array' });
}

/**
 * Generates a valid OOXML .xlsx spreadsheet using JSZip (zero extra dependencies).
 */
export async function buildXlsxFromRows(
  sheetName: string,
  rows: string[][]
): Promise<Uint8Array> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const safeSheet = escapeXml(sheetName.slice(0, 30) || 'Veriler');

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
  );

  zip.file(
    'xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="${safeSheet}" sheetId="1" r:id="rId1"/></sheets>
</workbook>`
  );

  zip.file(
    'xl/_rels/workbook.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`
  );

  const colName = (idx: number) => {
    let n = idx + 1;
    let s = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  };

  const rowsXml = rows
    .map(
      (row, rIdx) =>
        `<row r="${rIdx + 1}">${row
          .map(
            (val, cIdx) =>
              `<c r="${colName(cIdx)}${rIdx + 1}" t="inlineStr"><is><t>${escapeXml(
                val
              )}</t></is></c>`
          )
          .join('')}</row>`
    )
    .join('');

  zip.file(
    'xl/worksheets/sheet1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${rowsXml}</sheetData>
</worksheet>`
  );

  return zip.generateAsync({ type: 'uint8array' });
}

export function buildNotebookMarkdown(
  notebook: NotebookRecord,
  pages: NotebookPageMeta[],
  elementsByPage: Map<string, PageElement[]>,
  strokeCountByPage: Map<string, number>
): { markdown: string; warnings: string[] } {
  const warnings: string[] = [];
  const lines: string[] = [`# ${notebook.title}`, ''];

  let totalHandwriting = 0;
  let totalImages = 0;

  pages.forEach((page, idx) => {
    lines.push(`## ${idx + 1}. ${page.title}`, '');
    const sc = strokeCountByPage.get(page.id) ?? 0;
    totalHandwriting += sc;
    if (sc > 0) {
      lines.push(`> *Not: Bu sayfada ${sc} adet el yazısı çizgisi bulunmaktadır (Markdown formatında görsel çizgi olarak taşınmaz).*`, '');
    }

    const els = elementsByPage.get(page.id) ?? [];
    for (const el of els) {
      if (el.type === 'text') {
        lines.push(el.content, '');
      } else if (el.type === 'formula') {
        lines.push(`$$${el.expression}$$ ${el.unit ? `(${el.unit})` : ''}`, el.note, '');
      } else if (el.type === 'table' && el.rows.length > 0) {
        const header = el.rows[0];
        lines.push(`| ${header.join(' | ')} |`);
        lines.push(`| ${header.map(() => '---').join(' | ')} |`);
        for (let r = 1; r < el.rows.length; r += 1) {
          lines.push(`| ${el.rows[r].join(' | ')} |`);
        }
        lines.push('');
      } else if (el.type === 'image') {
        totalImages += 1;
        lines.push('![Eklenen Görsel](image-not-embedded)', '');
      }
      if (el.sourceRef) {
        lines.push(
          `*Kaynak: ${el.sourceRef.sourceTitle}${el.sourceRef.sourcePage ? ` s.${el.sourceRef.sourcePage}` : ''}*`,
          ''
        );
      }
    }
  });

  if (totalHandwriting > 0) {
    warnings.push(`${totalHandwriting} adet el yazısı çizgisi Markdown/DOCX içinde yer almaz. Çizimleri korumak için PDF/PNG dışa aktarın.`);
  }
  if (totalImages > 0) {
    warnings.push(`${totalImages} görsel Markdown metnine gömülmedi.`);
  }

  return { markdown: lines.join('\n'), warnings };
}

/**
 * Encrypts bytes with Web Crypto PBKDF2 + AES-256-GCM.
 * Returns a self-contained JSON envelope with salt, iv, and ciphertext.
 */
export async function encryptBytesAesGcm(
  bytes: Uint8Array,
  password: string
): Promise<Uint8Array> {
  if (!password || password.length < 4) {
    throw new Error('Şifre en az 4 karakter olmalıdır.');
  }
  const encoder = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );

  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    bytes as unknown as BufferSource
  );
  const envelope = {
    format: 'NEXORA-AES-256-GCM-V1',
    salt: Array.from(salt),
    iv: Array.from(iv),
    data: Array.from(new Uint8Array(cipherBuffer)),
  };
  return encoder.encode(JSON.stringify(envelope));
}
