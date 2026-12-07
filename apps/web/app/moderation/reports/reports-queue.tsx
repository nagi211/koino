"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { resolveReport, setPostStatus, setProfileStatus } from "@koino/core";
import type { ReportWithContext } from "@koino/core";
import { createClient } from "@/lib/supabase/client";
import { Avatar } from "../../avatar";
import { PostCard } from "../../post-card";

function BanIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="9" />
      <path d="M6 6l12 12" strokeLinecap="round" />
    </svg>
  );
}

/** Who a given report is actually about, if anyone — a report row itself
 * carries no profile id; it's derived from whichever branch of content it
 * resolved to (post author, comment author, or the revealed message sender). */
function reportedProfile(report: ReportWithContext): { id: string; username: string } | null {
  if (report.post) return { id: report.post.author_id, username: report.post.author_username };
  if (report.comment) return { id: report.comment.author_id, username: report.comment.author_username };
  if (report.target_type === "message" && report.message_sender) {
    return { id: report.message_sender.id, username: report.message_sender.username };
  }
  return null;
}

export function ReportsQueue({ reports, isAdmin }: { reports: ReportWithContext[]; isAdmin: boolean }) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function dismiss(reportId: string) {
    setError(null);
    setPendingId(reportId);
    try {
      await resolveReport(createClient(), reportId);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setPendingId(null);
    }
  }

  async function hidePost(report: ReportWithContext) {
    setError(null);
    setPendingId(report.id);
    try {
      const client = createClient();
      await setPostStatus(client, report.target_id, "hidden", report.reason);
      await resolveReport(client, report.id);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setPendingId(null);
    }
  }

  // Suspending doesn't resolve the report on its own — a suspended account's
  // existing content isn't touched by this, so the report stays open for a
  // separate Dismiss/Hide decision on the content itself.
  async function suspend(report: ReportWithContext) {
    const target = reportedProfile(report);
    if (!target) return;
    const confirmed = window.confirm(`Suspend @${target.username}? They won't be able to post, comment, or message until reactivated.`);
    if (!confirmed) return;
    setError(null);
    setPendingId(report.id);
    try {
      await setProfileStatus(createClient(), target.id, "suspended");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setPendingId(null);
    }
  }

  if (reports.length === 0) {
    return <p className="text-muted">No open reports.</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <p className="text-sm text-danger">{error}</p>}
      <ul className="flex flex-col gap-4">
        {reports.map((report) => (
          <li key={report.id} className="flex flex-col gap-3 rounded-2xl border border-card-border p-4">
            <div className="flex items-center justify-between gap-2 text-xs text-muted">
              <span>
                Reported by{" "}
                <Link href={`/profile/${report.reporter_username}`} className="hover:underline">
                  @{report.reporter_username}
                </Link>
              </span>
              <span>Reason: {report.reason}</span>
            </div>

            {report.post && (
              // PostCard is h-full internally, sized off whatever height its
              // parent actually has — every other place it's used sits
              // inside the feed's own h-full <li>; without an explicit
              // height here a photo/video post's media silently collapsed
              // to nothing.
              <div className="h-[32rem]">
                <PostCard
                  post={report.post}
                  actions={
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={pendingId === report.id}
                        onClick={() => dismiss(report.id)}
                        className="rounded-xl border border-card-border px-4 py-1.5 text-sm text-muted hover:text-foreground disabled:opacity-50"
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        disabled={pendingId === report.id}
                        onClick={() => hidePost(report)}
                        className="rounded-xl bg-danger px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                      >
                        Hide post
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          disabled={pendingId === report.id}
                          onClick={() => suspend(report)}
                          className="flex items-center gap-1.5 rounded-xl border border-danger px-4 py-1.5 text-sm font-medium text-danger disabled:opacity-50"
                        >
                          <BanIcon />
                          Suspend author
                        </button>
                      )}
                    </div>
                  }
                />
              </div>
            )}

            {report.comment && (
              <div className="flex flex-col gap-3 rounded-2xl border border-card-border bg-card p-4">
                <div className="flex items-start gap-3">
                  <Avatar url={report.comment.author_avatar_url} username={report.comment.author_username} size={32} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/profile/${report.comment.author_username}`} className="text-sm font-medium text-foreground hover:underline">
                      @{report.comment.author_username}
                    </Link>
                    <p className="text-sm text-foreground">{report.comment.body}</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={pendingId === report.id}
                    onClick={() => dismiss(report.id)}
                    className="rounded-xl border border-card-border px-4 py-1.5 text-sm text-muted hover:text-foreground disabled:opacity-50"
                  >
                    Dismiss
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={pendingId === report.id}
                      onClick={() => suspend(report)}
                      className="flex items-center gap-1.5 rounded-xl border border-danger px-4 py-1.5 text-sm font-medium text-danger disabled:opacity-50"
                    >
                      <BanIcon />
                      Suspend author
                    </button>
                  )}
                </div>
              </div>
            )}

            {report.target_type === "message" && report.message_sender && (
              <div className="flex flex-col gap-3 rounded-2xl border border-card-border bg-card p-4">
                <div className="flex items-center gap-3">
                  <Avatar url={report.message_sender.avatar_url} username={report.message_sender.username} size={32} />
                  <Link href={`/profile/${report.message_sender.username}`} className="text-sm font-medium text-foreground hover:underline">
                    @{report.message_sender.username}
                  </Link>
                </div>
                <p className="text-sm italic text-muted">Messages are private — the content isn&apos;t shown here, only who sent it.</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={pendingId === report.id}
                    onClick={() => dismiss(report.id)}
                    className="rounded-xl border border-card-border px-4 py-1.5 text-sm text-muted hover:text-foreground disabled:opacity-50"
                  >
                    Dismiss
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={pendingId === report.id}
                      onClick={() => suspend(report)}
                      className="flex items-center gap-1.5 rounded-xl border border-danger px-4 py-1.5 text-sm font-medium text-danger disabled:opacity-50"
                    >
                      <BanIcon />
                      Suspend sender
                    </button>
                  )}
                </div>
              </div>
            )}

            {!report.post && !report.comment && !(report.target_type === "message" && report.message_sender) && (
              <div className="flex flex-col items-start gap-2">
                <p className="text-sm italic text-muted">
                  {report.target_type === "message"
                    ? "Messages are private — the content isn't shown here, only that it was reported."
                    : "The reported content is no longer available."}
                </p>
                <button
                  type="button"
                  disabled={pendingId === report.id}
                  onClick={() => dismiss(report.id)}
                  className="rounded-xl border border-card-border px-4 py-1.5 text-sm text-muted hover:text-foreground disabled:opacity-50"
                >
                  Dismiss
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
