"use client";

import { Download, FileText, Image as ImageIcon, Mic, Paperclip, Video, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { downloadAttachment, errorMessage } from "@/lib/client/api";
import { fileProblem } from "@/lib/client/upload";
import { UPLOAD_ACCEPT } from "@/lib/domain/constants";
import { formatBytes, formatRelative } from "@/lib/domain/format";
import type { Attachment } from "@/lib/domain/types";
import { Button } from "./button";

const iconFor = (type: string) =>
  type.startsWith("image/") ? ImageIcon : type.startsWith("audio/") ? Mic : type.startsWith("video/") ? Video : FileText;

/** Button that opens the file dialog and passes on the files that are allowed. */
export function FileButton({ onFiles, loading, label = "Add files" }: { onFiles: (files: File[]) => void; loading?: boolean; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={UPLOAD_ACCEPT}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          const problems = files.map(fileProblem);
          for (const problem of problems) if (problem) toast.error(problem);
          const accepted = files.filter((_, i) => !problems[i]);
          if (accepted.length) onFiles(accepted);
        }}
      />
      <Button size="sm" loading={loading} onClick={() => input.current?.click()}>
        {!loading && <Paperclip />} {label}
      </Button>
    </>
  );
}

/** Files chosen in a form, uploaded after the record is saved. */
export function StagedFiles({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  return (
    <div className="space-y-2">
      {files.length > 0 && (
        <ul className="divide-y rounded-md border">
          {files.map((file, index) => {
            const Icon = iconFor(file.type);
            return (
              <li key={`${file.name}-${index}`} className="flex h-9 items-center gap-2 pr-1 pl-2.5 text-sm">
                <Icon aria-hidden className="size-4 shrink-0 text-muted" />
                <span className="min-w-0 flex-1 truncate">{file.name}</span>
                <span className="text-xs text-muted">{formatBytes(file.size)}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => onChange(files.filter((_, i) => i !== index))}
                >
                  <X />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex items-center gap-3">
        <FileButton onFiles={(added) => onChange([...files, ...added])} />
        <span className="text-xs text-muted">Images, PDF, Office, audio or MP4, up to 15 MB each</span>
      </div>
    </div>
  );
}

export function AttachmentList({ attachments }: { attachments: Attachment[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const download = async (file: Attachment) => {
    setBusy(file.id);
    try {
      await downloadAttachment(file.id, file.fileName);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  };
  return (
    <ul className="divide-y border-y">
      {attachments.map((file) => {
        const Icon = iconFor(file.contentType);
        return (
          <li key={file.id} className="flex min-h-10 items-center gap-2.5 text-sm">
            <Icon aria-hidden className="size-4 shrink-0 text-muted" />
            <span className="min-w-0 flex-1 truncate">{file.fileName}</span>
            <span className="text-xs whitespace-nowrap text-muted max-sm:hidden">
              {file.uploadedBy.name} · {formatRelative(file.createdAt)}
            </span>
            <span className="text-xs text-muted">{formatBytes(file.size)}</span>
            <Button variant="ghost" size="sm" loading={busy === file.id} onClick={() => download(file)} aria-label={`Download ${file.fileName}`}>
              {busy !== file.id && <Download />}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
