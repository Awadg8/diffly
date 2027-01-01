import "server-only";
import { AppError } from "../errors";

/** Minimal Gmail REST client. Read-only scope: Diffly never changes the mailbox. */
export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";

export interface GmailPart {
  mimeType?: string;
  filename?: string;
  headers?: { name: string; value: string }[];
  body?: { size?: number; data?: string; attachmentId?: string };
  parts?: GmailPart[];
}

export interface GmailMessage {
  id: string;
  threadId: string;
  /** Epoch milliseconds, as a string. */
  internalDate: string;
  snippet?: string;
  payload?: GmailPart;
}

/** What the sync needs from a mailbox. Tests supply their own. */
export interface Mailbox {
  listMessageIds(query: string, max: number): Promise<string[]>;
  getMessage(id: string): Promise<GmailMessage>;
}

export const redirectUri = () => `${process.env.APP_URL ?? "http://localhost:3000"}/api/integrations/gmail/callback`;

export const gmailCredentials = () => {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
};

export function authorizationUrl(state: string): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: gmailCredentials()!.clientId,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: GMAIL_SCOPE,
    access_type: "offline",
    prompt: "consent",
    state,
  }).toString();
  return url.toString();
}

async function requestToken(params: Record<string, string>) {
  const { clientId, clientSecret } = gmailCredentials()!;
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...params }),
    signal: AbortSignal.timeout(20_000),
  });
  const body = (await response.json()) as { access_token?: string; refresh_token?: string; scope?: string; error?: string };
  if (!response.ok || !body.access_token) {
    throw new AppError(
      502,
      body.error === "invalid_grant"
        ? "Google no longer accepts this connection. Disconnect Gmail and connect it again."
        : "Google did not accept the sign-in. Check the OAuth client settings.",
    );
  }
  return { accessToken: body.access_token, refreshToken: body.refresh_token, scope: body.scope ?? "" };
}

export const exchangeCode = (code: string) =>
  requestToken({ grant_type: "authorization_code", code, redirect_uri: redirectUri() });

async function gmailGet<T>(accessToken: string, path: string): Promise<T> {
  const response = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new AppError(502, `Gmail returned an error (${response.status}). Try again in a few minutes.`);
  return (await response.json()) as T;
}

export const getMailboxAddress = async (accessToken: string) =>
  (await gmailGet<{ emailAddress: string }>(accessToken, "profile")).emailAddress;

export async function openMailbox(refreshToken: string): Promise<Mailbox> {
  const { accessToken } = await requestToken({ grant_type: "refresh_token", refresh_token: refreshToken });
  return {
    async listMessageIds(query, max) {
      const params = new URLSearchParams({ q: query, maxResults: String(max) });
      const result = await gmailGet<{ messages?: { id: string }[] }>(accessToken, `messages?${params}`);
      return (result.messages ?? []).map((message) => message.id);
    },
    getMessage: (id) => gmailGet<GmailMessage>(accessToken, `messages/${encodeURIComponent(id)}?format=full`),
  };
}
