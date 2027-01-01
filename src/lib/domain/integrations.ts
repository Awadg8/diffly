/** What the settings page shows. Never includes tokens. */
export interface GmailStatus {
  state: "NOT_CONFIGURED" | "DISCONNECTED" | "CONNECTED";
  /** Names of server settings that still have to be provided. */
  missing: string[];
  mailbox: string | null;
  query: string;
  lastSyncAt: string | null;
  lastError: string | null;
  aiConfigured: boolean;
  scheduleConfigured: boolean;
}
