// Android app (Capacitor). The WebView ignores <a download>, so files leave the app
// through the system share sheet instead (save to Files/Drive, send by mail, …).
import { Capacitor } from '@capacitor/core';

export const isNativeApp = Capacitor.isNativePlatform();

const EXPORT_DIR = 'export';
// multiple of 3 bytes, so the base64 of consecutive chunks can simply be appended
const CHUNK = 3 * 1024 * 1024;

const base64Of = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve((r.result as string).slice((r.result as string).indexOf(',') + 1));
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});

/**
 * Writes the blob to the app cache in chunks (backups can be hundreds of MB) and opens
 * the share sheet. Resolves false if the user closed the sheet without choosing a target.
 */
export async function shareFile(blob: Blob, filename: string, dialogTitle: string): Promise<boolean> {
  const { Directory, Filesystem } = await import('@capacitor/filesystem');
  const { Share } = await import('@capacitor/share');
  // only ever keep the latest export in the cache
  await Filesystem.rmdir({ path: EXPORT_DIR, directory: Directory.Cache, recursive: true }).catch(() => {});
  const path = `${EXPORT_DIR}/${filename}`;
  let offset = 0;
  do {
    const data = await base64Of(blob.slice(offset, offset + CHUNK));
    if (offset === 0) await Filesystem.writeFile({ path, data, directory: Directory.Cache, recursive: true });
    else await Filesystem.appendFile({ path, data, directory: Directory.Cache });
    offset += CHUNK;
  } while (offset < blob.size);
  const { uri } = await Filesystem.getUri({ path, directory: Directory.Cache });
  try {
    await Share.share({ title: filename, files: [uri], dialogTitle });
    return true;
  } catch (e) {
    if (/cancel/i.test((e as Error)?.message ?? '')) return false;
    throw e;
  }
}
