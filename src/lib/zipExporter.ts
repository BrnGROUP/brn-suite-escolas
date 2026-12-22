/**
 * Zero-dependency client-side ZIP archive builder (PKZIP Store method with UTF-8 filenames + IEEE CRC-32).
 * Store mode is ideal for already-compressed files like PDF, JPEG, PNG, and DOCX — fast and low-memory.
 */

export interface ZipEntryInput {
    path: string;
    data: Uint8Array;
    modifiedAt?: Date;
}

export interface RemoteZipFileItem {
    url: string;
    path: string;
}

export interface ZipDownloadProgress {
    completed: number;
    total: number;
    failed: number;
    currentFile?: string;
}

const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) {
            c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        }
        table[i] = c >>> 0;
    }
    return table;
})();

export const crc32 = (bytes: Uint8Array): number => {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
        const byte = bytes[i] ?? 0;
        crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
};

const toDosTimeDate = (date: Date): { dosTime: number; dosDate: number } => {
    const year = Math.max(1980, date.getFullYear());
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const hours = date.getHours();
    const minutes = date.getMinutes();
    const seconds = Math.floor(date.getSeconds() / 2);

    const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
    const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
    return { dosTime, dosDate };
};

export const createZipArchive = (entries: ZipEntryInput[]): Uint8Array => {
    const encoder = new TextEncoder();
    const localParts: Uint8Array[] = [];
    const centralParts: Uint8Array[] = [];
    let offset = 0;

    // Deduplicate paths inside archive
    const usedPaths = new Set<string>();

    for (const entry of entries) {
        let safePath = entry.path.replace(/^\/+/, '').replace(/\\/g, '/');
        if (usedPaths.has(safePath)) {
            const dotIdx = safePath.lastIndexOf('.');
            const base = dotIdx > 0 ? safePath.slice(0, dotIdx) : safePath;
            const ext = dotIdx > 0 ? safePath.slice(dotIdx) : '';
            let counter = 2;
            while (usedPaths.has(`${base} (${counter})${ext}`)) {
                counter++;
            }
            safePath = `${base} (${counter})${ext}`;
        }
        usedPaths.add(safePath);

        const nameBytes = encoder.encode(safePath);
        const data = entry.data;
        const checksum = crc32(data);
        const { dosTime, dosDate } = toDosTimeDate(entry.modifiedAt || new Date());

        // Local file header (30 bytes + filename)
        const localHeader = new Uint8Array(30 + nameBytes.length);
        const lv = new DataView(localHeader.buffer);
        lv.setUint32(0, 0x04034b50, true); // Signature
        lv.setUint16(4, 20, true);         // Version needed (2.0)
        lv.setUint16(6, 0x0800, true);     // General purpose bit 11 = UTF-8 filename
        lv.setUint16(8, 0, true);          // Compression: 0 = Store
        lv.setUint16(10, dosTime, true);
        lv.setUint16(12, dosDate, true);
        lv.setUint32(14, checksum, true);
        lv.setUint32(18, data.length, true);
        lv.setUint32(22, data.length, true);
        lv.setUint16(26, nameBytes.length, true);
        lv.setUint16(28, 0, true);         // Extra field length
        localHeader.set(nameBytes, 30);

        localParts.push(localHeader, data);

        // Central directory header (46 bytes + filename)
        const centralHeader = new Uint8Array(46 + nameBytes.length);
        const cv = new DataView(centralHeader.buffer);
        cv.setUint32(0, 0x02014b50, true); // Signature
        cv.setUint16(4, 20, true);         // Version made by
        cv.setUint16(6, 20, true);         // Version needed
        cv.setUint16(8, 0x0800, true);     // UTF-8 flag
        cv.setUint16(10, 0, true);         // Store
        cv.setUint16(12, dosTime, true);
        cv.setUint16(14, dosDate, true);
        cv.setUint32(16, checksum, true);
        cv.setUint32(20, data.length, true);
        cv.setUint32(24, data.length, true);
        cv.setUint16(28, nameBytes.length, true);
        cv.setUint16(30, 0, true);         // Extra length
        cv.setUint16(32, 0, true);         // Comment length
        cv.setUint16(34, 0, true);         // Disk number
        cv.setUint16(36, 0, true);         // Internal attrs
        cv.setUint32(38, 0, true);         // External attrs
        cv.setUint32(42, offset, true);    // Local header offset
        centralHeader.set(nameBytes, 46);

        centralParts.push(centralHeader);
        offset += localHeader.length + data.length;
    }

    const centralDirSize = centralParts.reduce((sum, part) => sum + part.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);       // EOCD signature
    ev.setUint16(4, 0, true);                // Disk number
    ev.setUint16(6, 0, true);                // Start disk
    ev.setUint16(8, entries.length, true);   // Entries on disk
    ev.setUint16(10, entries.length, true);  // Total entries
    ev.setUint32(12, centralDirSize, true);  // Central dir size
    ev.setUint32(16, offset, true);          // Central dir offset
    ev.setUint16(20, 0, true);               // Comment length

    const totalSize = offset + centralDirSize + eocd.length;
    const output = new Uint8Array(totalSize);
    let cursor = 0;
    for (const part of localParts) {
        output.set(part, cursor);
        cursor += part.length;
    }
    for (const part of centralParts) {
        output.set(part, cursor);
        cursor += part.length;
    }
    output.set(eocd, cursor);

    return output;
};

export const downloadRemoteFilesAsZip = async (
    items: RemoteZipFileItem[],
    zipFilename: string,
    onProgress?: (progress: ZipDownloadProgress) => void
): Promise<{ added: number; failed: number }> => {
    const entries: ZipEntryInput[] = [];
    let completed = 0;
    let failed = 0;
    const total = items.length;

    // Fetch with modest concurrency (4 at a time) so browser/storage stays responsive
    const concurrency = 4;
    let index = 0;

    const worker = async () => {
        while (index < total) {
            const currentIdx = index++;
            const item = items[currentIdx];
            if (!item) continue;
            try {
                const res = await fetch(item.url);
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const buf = await res.arrayBuffer();
                entries.push({
                    path: item.path,
                    data: new Uint8Array(buf),
                });
            } catch {
                failed++;
            } finally {
                completed++;
                onProgress?.({
                    completed,
                    total,
                    failed,
                    currentFile: item.path.split('/').pop(),
                });
            }
        }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, total) }, () => worker()));

    if (entries.length === 0) {
        return { added: 0, failed };
    }

    const zipBytes = createZipArchive(entries);
    const blob = new Blob([zipBytes as unknown as BlobPart], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = zipFilename.endsWith('.zip') ? zipFilename : `${zipFilename}.zip`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);

    return { added: entries.length, failed };
};
