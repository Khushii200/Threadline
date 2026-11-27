import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

const MAX = 10 * 1024 * 1024;

/** Pick photos (camera roll; on a phone the picker also offers the camera). Returns [] if cancelled. */
export async function pickPhotos(limit = 5): Promise<{ uri: string; name: string }[]> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsMultipleSelection: limit > 1, selectionLimit: limit, quality: 0.6 });
  if (r.canceled) return [];
  if (r.assets.some((a) => (a.fileSize ?? 0) > MAX)) throw new Error('Use photos under 10 MB.');
  return r.assets.map((a, i) => ({ uri: a.uri, name: a.fileName ?? `photo-${i + 1}.jpg` }));
}

export async function pickDocument(): Promise<{ uri: string; name: string; size?: number } | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
  if (r.canceled) return null;
  const a = r.assets[0];
  if ((a.size ?? 0) > MAX) throw new Error('Use a PDF or photo under 10 MB.');
  return { uri: a.uri, name: a.name, size: a.size ?? undefined };
}
