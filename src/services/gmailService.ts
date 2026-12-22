export interface GmailInboxMessage {
  id: string;
  threadId: string;
  fromRaw: string;
  fromName: string;
  fromEmail: string;
  subject: string;
  snippet: string;
  bodyText: string;
  dateIso: string;
  messageIdHeader?: string;
}

export class GmailAuthError extends Error {
  readonly status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = 'GmailAuthError';
    this.status = status;
  }
}

function decodeBase64Url(input: string): string {
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function parseFromHeader(fromRaw: string): { name: string; email: string } {
  const match = fromRaw.match(/^(?:"?([^"]*)"?\s)?<?([^\s<>]+@[^\s<>]+)>?$/);
  if (!match) {
    return { name: fromRaw.trim() || 'Contato Gmail', email: fromRaw.trim() };
  }
  const email = match[2].trim();
  const name = (match[1] || email.split('@')[0] || 'Contato Gmail').trim();
  return { name, email };
}

interface GmailPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPart[];
}

function extractPlainBody(payload?: GmailPart): string {
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64Url(payload.body.data).trim();
  }
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      const text = extractPlainBody(part);
      if (text) return text;
    }
  }
  if (payload.body?.data) {
    return decodeBase64Url(payload.body.data)
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return '';
}

export async function fetchRecentGmailMessages(
  accessToken: string,
  maxResults = 10
): Promise<GmailInboxMessage[]> {
  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent('in:inbox')}&maxResults=${maxResults}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (listRes.status === 401 || listRes.status === 403) {
    throw new GmailAuthError(
      'A sessão do Gmail expirou ou precisa de permissão novamente. Entre com o Google para atualizar.',
      listRes.status
    );
  }
  if (!listRes.ok) {
    throw new Error(`Erro ao listar mensagens do Gmail (HTTP ${listRes.status}).`);
  }

  const listJson = (await listRes.json()) as {
    messages?: Array<{ id: string; threadId: string }>;
  };

  if (!listJson.messages || listJson.messages.length === 0) {
    return [];
  }

  const details = await Promise.all(
    listJson.messages.slice(0, maxResults).map(async (item) => {
      const detailRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(item.id)}?format=full`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (detailRes.status === 401) {
        throw new GmailAuthError('Sessão do Gmail expirada.', 401);
      }
      if (!detailRes.ok) return null;

      const msg = (await detailRes.json()) as {
        id: string;
        threadId: string;
        snippet?: string;
        internalDate?: string;
        payload?: GmailPart & {
          headers?: Array<{ name: string; value: string }>;
        };
      };

      const headers = msg.payload?.headers ?? [];
      const header = (name: string) =>
        headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';

      const fromRaw = header('From');
      const parsedFrom = parseFromHeader(fromRaw);
      const subject = header('Subject') || '(Sem assunto)';
      const messageIdHeader = header('Message-ID') || undefined;
      const bodyText = extractPlainBody(msg.payload) || msg.snippet || '';
      const dateMs = msg.internalDate ? Number(msg.internalDate) : Date.now();

      const parsed: GmailInboxMessage = {
        id: msg.id,
        threadId: msg.threadId,
        fromRaw,
        fromName: parsedFrom.name,
        fromEmail: parsedFrom.email,
        subject,
        snippet: msg.snippet ?? bodyText.slice(0, 140),
        bodyText: bodyText.slice(0, 2000),
        dateIso: new Date(Number.isFinite(dateMs) ? dateMs : Date.now()).toISOString(),
        messageIdHeader,
      };
      return parsed;
    })
  );

  return details.filter((m): m is GmailInboxMessage => m !== null);
}

export async function sendGmailReply(
  accessToken: string,
  params: {
    to: string;
    subject: string;
    body: string;
    threadId?: string;
    inReplyTo?: string;
  }
): Promise<{ id: string; threadId?: string }> {
  const safeSubject = params.subject.startsWith('Re:')
    ? params.subject
    : `Re: ${params.subject}`;

  const encodedSubject = `=?UTF-8?B?${btoa(
    String.fromCharCode(...new TextEncoder().encode(safeSubject))
  )}?=`;

  const lines = [
    `To: ${params.to}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
  ];

  if (params.inReplyTo) {
    lines.push(`In-Reply-To: ${params.inReplyTo}`);
    lines.push(`References: ${params.inReplyTo}`);
  }

  lines.push('', params.body);
  const raw = encodeBase64Url(lines.join('\r\n'));

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      raw,
      ...(params.threadId ? { threadId: params.threadId } : {}),
    }),
  });

  if (res.status === 401 || res.status === 403) {
    throw new GmailAuthError(
      'Permissão do Gmail expirada ou insuficiente. Reconecte sua conta Google.',
      res.status
    );
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Falha ao enviar e-mail via Gmail (HTTP ${res.status}). ${errText.slice(0, 120)}`);
  }

  return (await res.json()) as { id: string; threadId?: string };
}
