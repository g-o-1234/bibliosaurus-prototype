import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { accountClient } from "@/lib/account-client";
import type { BookSourceInfo } from "@/lib/book-text-loader";
import type { GBook } from "@/lib/gutendex";
import {
  estimateOfflineStorage,
  flushPendingProgressSync,
  getOfflineBookIndex,
  getOfflineTotalBytes,
  getPendingSyncQueue,
  OFFLINE_BOOKS_CHANGE_EVENT,
  removeOfflineBook,
  saveBookForOffline,
  type OfflineBookSummary,
  type StorageEstimateInfo,
} from "@/lib/offline-books";

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  return isOnline;
}

export function useOfflineBooks() {
  const [offlineBooks, setOfflineBooks] = useState<OfflineBookSummary[]>([]);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [storageEstimate, setStorageEstimate] = useState<StorageEstimateInfo | null>(null);
  const [savingBookId, setSavingBookId] = useState<number | null>(null);

  const refresh = useCallback(() => {
    setOfflineBooks(getOfflineBookIndex());
    setPendingSyncCount(getPendingSyncQueue().length);
    void estimateOfflineStorage().then(setStorageEstimate);
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener(OFFLINE_BOOKS_CHANGE_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(OFFLINE_BOOKS_CHANGE_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [refresh]);

  const isOffline = useCallback(
    (bookId: number) => offlineBooks.some((b) => b.id === bookId),
    [offlineBooks],
  );

  const saveOffline = useCallback(
    async (
      book: GBook,
      payload: {
        text: string;
        format: "html" | "text";
        source?: string | undefined;
        info: BookSourceInfo;
      },
    ) => {
      setSavingBookId(book.id);
      try {
        const res = await saveBookForOffline(book, payload);
        setOfflineBooks(res.books);
        void estimateOfflineStorage().then(setStorageEstimate);
        return res.saved;
      } finally {
        setSavingBookId(null);
      }
    },
    [],
  );

  const removeOffline = useCallback(async (bookId: number) => {
    const next = await removeOfflineBook(bookId);
    setOfflineBooks(next);
    void estimateOfflineStorage().then(setStorageEstimate);
    return next;
  }, []);

  return {
    offlineBooks,
    totalBytes: getOfflineTotalBytes(),
    storageEstimate,
    pendingSyncCount,
    savingBookId,
    isOffline,
    saveOffline,
    removeOffline,
    refresh,
  };
}

/**
 * Automatically synchronizes queued offline reading position updates whenever
 * the app mounts online or reconnects after being offline.
 */
export function useOfflineSyncBootstrap(onSynced?: () => void) {
  const isOnline = useOnlineStatus();

  useEffect(() => {
    if (!isOnline) return;
    let cancelled = false;

    const runSync = async (showToast: boolean) => {
      if (getPendingSyncQueue().length === 0) return;
      const res = await flushPendingProgressSync(
        accountClient as unknown as Parameters<typeof flushPendingProgressSync>[0],
      );
      if (cancelled) return;
      if (res.synced > 0) {
        onSynced?.();
        if (showToast) {
          toast.success(
            res.synced === 1
              ? "Synced 1 offline reading update."
              : `Synced ${res.synced} offline reading updates.`,
          );
        }
      }
    };

    void runSync(false);
    const onReconnect = () => void runSync(true);
    window.addEventListener("online", onReconnect);
    return () => {
      cancelled = true;
      window.removeEventListener("online", onReconnect);
    };
  }, [isOnline, onSynced]);
}
