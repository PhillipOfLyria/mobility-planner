import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import type { MediaKind } from './db';

/** Wybrane, ale jeszcze nie zapisane medium (plik tymczasowy z selektora). */
export interface PickedMedia {
  uri: string;
  kind: MediaKind;
  ext: string;
}

function mediaDir(): Directory {
  const dir = new Directory(Paths.document, 'media');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

function extensionOf(asset: ImagePicker.ImagePickerAsset, kind: MediaKind): string {
  const source = asset.fileName || asset.uri;
  const match = /\.([a-zA-Z0-9]{2,5})(?:\?.*)?$/.exec(source);
  if (match) return match[1].toLowerCase();
  if (asset.mimeType === 'image/gif') return 'gif';
  return kind === 'video' ? 'mp4' : 'jpg';
}

/**
 * GIF/zdjęcie: bez edycji i z jakością 1, żeby GIF nie stracił animacji.
 * Wideo: z edycją, iOS pokazuje wtedy przycinanie fragmentu.
 */
export async function pickMedia(kind: MediaKind): Promise<PickedMedia | null> {
  const result = await ImagePicker.launchImageLibraryAsync(
    kind === 'image'
      ? {
          mediaTypes: ['images'],
          allowsEditing: false,
          quality: 1,
          preferredAssetRepresentationMode:
            ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
        }
      : {
          mediaTypes: ['videos'],
          allowsEditing: true,
          videoMaxDuration: 600,
        },
  );
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  const realKind: MediaKind = asset.type === 'video' ? 'video' : 'image';
  return { uri: asset.uri, kind: realKind, ext: extensionOf(asset, realKind) };
}

/** Kopiuje wybrane medium do pamięci aplikacji. Zwraca samą nazwę pliku do zapisania w bazie. */
export function saveMedia(picked: PickedMedia): string {
  const name = `${randomUUID()}.${picked.ext}`;
  new File(picked.uri).copySync(new File(mediaDir(), name));
  return name;
}

export function mediaUri(fileName: string): string {
  return new File(mediaDir(), fileName).uri;
}

export function deleteMedia(fileName: string | null | undefined): void {
  if (!fileName) return;
  try {
    const f = new File(mediaDir(), fileName);
    if (f.exists) f.delete();
  } catch {
    // Brak pliku nie jest błędem krytycznym.
  }
}
