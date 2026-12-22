export interface SyncableAttachment {
    id?: string;
    name?: string;
    url?: string;
    category?: string;
    source?: string;
    [key: string]: any;
}

const normalizeUrl = (url?: string | null): string => (url || '').trim();

/**
 * Removes any attachment matching a removed URL (preferred) or removed ID.
 */
export const removeAttachmentsByKeys = <T extends SyncableAttachment>(
    list: T[] | null | undefined,
    removedUrls: Set<string>,
    removedIds: Set<string> = new Set()
): T[] => {
    if (!Array.isArray(list) || list.length === 0) return [];
    if (removedUrls.size === 0 && removedIds.size === 0) return [...list];

    return list.filter((att) => {
        const url = normalizeUrl(att?.url);
        if (url && removedUrls.has(url)) return false;
        if (att?.id && removedIds.has(String(att.id))) return false;
        return true;
    });
};

/**
 * Strips UI-only metadata (such as `source: 'accountability'`) before persisting attachments to Postgres.
 */
export const stripAttachmentUiMeta = <T extends SyncableAttachment>(
    list: T[] | null | undefined
): Array<Omit<T, 'source'>> => {
    if (!Array.isArray(list) || list.length === 0) return [];
    return list.map(({ source: _source, ...rest }) => rest);
};

/**
 * Synchronizes a financial entry's attachments from an accountability process save:
 * 1) Removes any attachments deleted during the editing session (matching URL or ID).
 * 2) Appends any process attachments whose URL is not yet present on the entry.
 */
export const syncEntryAttachmentsFromProcess = <T extends SyncableAttachment>(
    entryAttachments: T[] | null | undefined,
    processAttachments: T[] | null | undefined,
    removedUrls: Set<string>,
    removedIds: Set<string> = new Set()
): Array<Omit<T, 'source'>> => {
    const cleanedEntry = stripAttachmentUiMeta(
        removeAttachmentsByKeys(entryAttachments, removedUrls, removedIds)
    );
    const cleanedProcess = stripAttachmentUiMeta(
        removeAttachmentsByKeys(processAttachments, removedUrls, removedIds)
    );

    const existingUrls = new Set(
        cleanedEntry.map((a) => normalizeUrl(a.url)).filter(Boolean)
    );

    const merged: Array<Omit<T, 'source'>> = [...cleanedEntry];
    for (const att of cleanedProcess) {
        const url = normalizeUrl(att.url);
        if (url && existingUrls.has(url)) continue;
        if (url) existingUrls.add(url);
        merged.push(att);
    }
    return merged;
};
