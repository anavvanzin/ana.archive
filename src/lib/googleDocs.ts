/**
 * Google Docs & Drive API Client for IURIS VISIO
 * Operates client-side using OAuth Bearer access token
 */

export interface GoogleDocSummary {
  id: string;
  name: string;
  modifiedTime?: string;
  createdTime?: string;
  webViewLink?: string;
  iconLink?: string;
  owners?: Array<{ displayName?: string; emailAddress?: string }>;
}

export interface GoogleDocDetail {
  documentId: string;
  title: string;
  revisionId?: string;
  body?: {
    content?: any[];
  };
  plainText: string;
  webViewLink: string;
}

/**
 * List Google Docs documents from user's Google Drive
 */
export async function listGoogleDocs(
  accessToken: string,
  searchQuery?: string,
  pageSize = 20
): Promise<GoogleDocSummary[]> {
  let q = "mimeType='application/vnd.google-apps.document' and trashed=false";
  if (searchQuery && searchQuery.trim()) {
    const escaped = searchQuery.replace(/'/g, "\\'");
    q += ` and name contains '${escaped}'`;
  }

  const url = new URL('https://www.googleapis.com/drive/v3/files');
  url.searchParams.set('q', q);
  url.searchParams.set('fields', 'files(id,name,modifiedTime,createdTime,webViewLink,iconLink,owners)');
  url.searchParams.set('orderBy', 'modifiedTime desc');
  url.searchParams.set('pageSize', pageSize.toString());

  const response = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    const message = errData?.error?.message || response.statusText;
    throw new Error(`Erro ao listar documentos do Google Drive: ${message}`);
  }

  const data = await response.json();
  return data.files || [];
}

/**
 * Get a specific Google Doc and parse its textual content into markdown
 */
export async function getGoogleDoc(
  accessToken: string,
  documentId: string
): Promise<GoogleDocDetail> {
  const url = `https://docs.googleapis.com/v1/documents/${documentId}`;
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    const message = errData?.error?.message || response.statusText;
    throw new Error(`Erro ao carregar documento do Google Docs: ${message}`);
  }

  const data = await response.json();
  const plainText = extractDocText(data);

  return {
    documentId: data.documentId,
    title: data.title,
    revisionId: data.revisionId,
    body: data.body,
    plainText,
    webViewLink: `https://docs.google.com/document/d/${data.documentId}/edit`,
  };
}

/**
 * Extract human-readable text and headings from Google Docs structuralElements
 */
export function extractDocText(doc: any): string {
  if (!doc?.body?.content) return '';

  const chunks: string[] = [];

  for (const element of doc.body.content) {
    if (element.paragraph) {
      const p = element.paragraph;
      const namedStyle = p.paragraphStyle?.namedStyleType || 'NORMAL_TEXT';
      let paragraphText = '';

      if (p.elements) {
        for (const el of p.elements) {
          if (el.textRun?.content) {
            paragraphText += el.textRun.content;
          }
        }
      }

      // Format based on style
      const trimmed = paragraphText.trim();
      if (!trimmed) {
        // preserve blank line
        chunks.push('');
        continue;
      }

      if (namedStyle === 'TITLE') {
        chunks.push(`# ${trimmed}\n`);
      } else if (namedStyle === 'HEADING_1') {
        chunks.push(`\n## ${trimmed}\n`);
      } else if (namedStyle === 'HEADING_2') {
        chunks.push(`\n### ${trimmed}\n`);
      } else if (namedStyle === 'HEADING_3') {
        chunks.push(`\n#### ${trimmed}\n`);
      } else if (p.bullet) {
        chunks.push(`* ${trimmed}`);
      } else {
        chunks.push(trimmed);
      }
    } else if (element.table) {
      // Basic table extraction
      chunks.push('\n[Tabela incorporada]\n');
    }
  }

  return chunks.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Create a new Google Doc and optionally populate with initial content
 */
export async function createGoogleDoc(
  accessToken: string,
  title: string,
  initialContent?: string
): Promise<{ documentId: string; title: string; webViewLink: string }> {
  // 1. Create document
  const createRes = await fetch('https://docs.googleapis.com/v1/documents', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title }),
  });

  if (!createRes.ok) {
    const errData = await createRes.json().catch(() => ({}));
    throw new Error(`Erro ao criar Google Doc: ${errData?.error?.message || createRes.statusText}`);
  }

  const createdDoc = await createRes.json();
  const documentId = createdDoc.documentId;
  const webViewLink = `https://docs.google.com/document/d/${documentId}/edit`;

  // 2. Insert initial content if provided
  if (initialContent && initialContent.trim()) {
    const batchRes = await fetch(`https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              location: { index: 1 },
              text: initialContent.trim() + '\n',
            },
          },
        ],
      }),
    });

    if (!batchRes.ok) {
      console.warn('Doc created, but initial text insert had an issue:', await batchRes.text());
    }
  }

  return {
    documentId,
    title: createdDoc.title || title,
    webViewLink,
  };
}

/**
 * Append text content to an existing Google Doc
 */
export async function appendContentToGoogleDoc(
  accessToken: string,
  documentId: string,
  textToAppend: string
): Promise<void> {
  // Get document to find document end index
  const docRes = await fetch(`https://docs.googleapis.com/v1/documents/${documentId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!docRes.ok) {
    throw new Error('Não foi possível verificar a extensão do documento para inserção.');
  }

  const doc = await docRes.json();
  const content = doc.body?.content || [];
  let insertIndex = 1;

  if (content.length > 0) {
    const lastElem = content[content.length - 1];
    insertIndex = Math.max(1, (lastElem.endIndex || 2) - 1);
  }

  const payload = {
    requests: [
      {
        insertText: {
          location: { index: insertIndex },
          text: '\n\n' + textToAppend.trim() + '\n',
        },
      },
    ],
  };

  const updateRes = await fetch(`https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!updateRes.ok) {
    const err = await updateRes.json().catch(() => ({}));
    throw new Error(`Erro ao anexar ao Google Doc: ${err?.error?.message || updateRes.statusText}`);
  }
}

/**
 * Delete a Google Doc (Moves to trash / deletes in Google Drive)
 * ALWAYS require user confirmation before calling this function!
 */
export async function deleteGoogleDoc(
  accessToken: string,
  documentId: string
): Promise<void> {
  const deleteRes = await fetch(`https://www.googleapis.com/drive/v3/files/${documentId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!deleteRes.ok && deleteRes.status !== 204) {
    const err = await deleteRes.json().catch(() => ({}));
    throw new Error(`Erro ao excluir documento: ${err?.error?.message || deleteRes.statusText}`);
  }
}
