"use client";

/**
 * DocumentGallery — shows vehicle documents with download links.
 * Visual hint: "document_gallery"
 */

import { cn } from "@/lib/cn";

interface DocumentEntry {
  document_id: string;
  type: string;
  display_name: string;
  valid_until?: string;
  size_bytes?: number;
  download_url?: string;
  url_expires_in_seconds?: number;
}

interface DocumentGalleryProps {
  data: Record<string, unknown>;
  onSendTurn?: (text: string) => void;
}

const TYPE_ICON: Record<string, string> = {
  rc: "doc.fill",
  insurance: "shield.fill",
  warranty: "checkmark.seal.fill",
  manual: "book.fill",
  service_history: "wrench.fill",
};

function humanSize(bytes: number) {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  if (bytes >= 1_000) return `${(bytes / 1_000).toFixed(0)} KB`;
  return `${bytes} B`;
}

export default function DocumentGallery({ data, onSendTurn }: DocumentGalleryProps) {
  const documents = (data.documents as DocumentEntry[]) ?? [];
  const requiresAuth = Boolean(data.requires_auth);

  if (requiresAuth) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6">
        <p className="text-on-surface-variant text-sm">
          Please verify your identity to access your documents.
        </p>
        <button
          onClick={() => onSendTurn?.("Verify my identity to access documents")}
          className="mt-3 w-full rounded-lg bg-primary text-on-primary text-sm py-2"
        >
          Verify with OTP
        </button>
      </div>
    );
  }

  if (documents.length === 0) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6">
        <p className="text-on-surface-variant text-sm">
          No documents available. Documents will appear here after vehicle delivery.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="font-mono text-xs text-on-surface-variant uppercase tracking-wider">
        {documents.length} document{documents.length !== 1 ? "s" : ""} on file
      </p>
      {documents.map((doc) => {
        const isExpiringSoon = doc.valid_until &&
          new Date(doc.valid_until) < new Date(Date.now() + 60 * 24 * 3600 * 1000);

        return (
          <div
            key={doc.document_id}
            className={cn(
              "bg-surface-container-lowest border rounded-xl p-4 flex items-center gap-3",
              isExpiringSoon ? "border-tertiary/50" : "border-outline-variant",
            )}
          >
            <div className={cn(
              "w-10 h-10 rounded-lg flex items-center justify-center text-lg flex-shrink-0",
              "bg-primary/10",
            )}>
              <span className="text-primary text-xs font-mono">
                {doc.type.slice(0, 2).toUpperCase()}
              </span>
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-on-surface truncate">
                {doc.display_name}
              </p>
              <p className="text-xs text-on-surface-variant">
                {doc.valid_until
                  ? `Valid until: ${doc.valid_until.slice(0, 10)}`
                  : "No expiry"}
                {doc.size_bytes ? ` · ${humanSize(doc.size_bytes)}` : ""}
              </p>
            </div>

            {doc.download_url ? (
              <a
                href={doc.download_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-shrink-0 text-xs text-primary border border-primary/30 rounded px-2 py-1 hover:bg-primary/5 transition-colors"
              >
                Download
              </a>
            ) : (
              onSendTurn && (
                <button
                  onClick={() => onSendTurn(`Download my ${doc.display_name}`)}
                  className="flex-shrink-0 text-xs text-primary border border-primary/30 rounded px-2 py-1 hover:bg-primary/5 transition-colors"
                >
                  Get link
                </button>
              )
            )}
          </div>
        );
      })}
    </div>
  );
}
