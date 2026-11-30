import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MediaView } from '../../components/MediaView';
import {
  countPlansUsingExercise,
  createExercise,
  deleteExercise,
  getExercise,
  updateExercise,
  type ExerciseType,
  type MediaKind,
  type Mode,
} from '../../lib/db';
import { deleteMedia, mediaUri, pickMedia, saveMedia, type PickedMedia } from '../../lib/media';
import { colors, TYPE_META, TYPE_ORDER } from '../../lib/theme';
import { AmountStepper, DEFAULT_AMOUNT, MODE_OPTIONS, Segmented } from '../../components/ui';

type MediaState =
  | { source: 'stored'; kind: MediaKind; file: string }
  | { source: 'picked'; kind: MediaKind; picked: PickedMedia }
  | null;

export default function ExerciseFormScreen() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const exerciseId = isNew ? null : Number(id);

  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<ExerciseType>('stretch');
  const [mode, setMode] = useState<Mode>('time');
  const [amounts, setAmounts] = useState<Record<Mode, number>>({ ...DEFAULT_AMOUNT });
  const [media, setMedia] = useState<MediaState>(null);
  const [originalFile, setOriginalFile] = useState<string | null>(null);

  useEffect(() => {
    if (exerciseId === null) return;
    getExercise(db, exerciseId)
      .then((e) => {
        if (!e) {
          Alert.alert('Nie znaleziono ćwiczenia');
          router.back();
          return;
        }
        setName(e.name);
        setDescription(e.description);
        setType(e.type);
        setMode(e.mode);
        setAmounts((a) => ({ ...a, [e.mode]: e.amount }));
        if (e.media_file && e.media_kind) {
          setMedia({ source: 'stored', kind: e.media_kind, file: e.media_file });
        }
        setOriginalFile(e.media_file);
      })
      .catch((err) => Alert.alert('Błąd odczytu', String(err)))
      .finally(() => setLoading(false));
  }, [db, exerciseId]);

  const amount = amounts[mode];

  function setAmount(value: number) {
    setAmounts((a) => ({ ...a, [mode]: value }));
  }

  async function choose(kind: MediaKind) {
    try {
      const picked = await pickMedia(kind);
      if (picked) setMedia({ source: 'picked', kind: picked.kind, picked });
    } catch (err) {
      Alert.alert('Nie udało się wybrać pliku', String(err));
    }
  }

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert('Podaj nazwę ćwiczenia');
      return;
    }
    setSaving(true);
    let newFile: string | null = null;
    try {
      let mediaFile: string | null = null;
      let mediaKind: MediaKind | null = null;
      if (media?.source === 'picked') {
        newFile = saveMedia(media.picked);
        mediaFile = newFile;
        mediaKind = media.kind;
      } else if (media?.source === 'stored') {
        mediaFile = media.file;
        mediaKind = media.kind;
      }
      const input = {
        name: trimmed,
        description: description.trim(),
        type,
        mode,
        amount,
        media_file: mediaFile,
        media_kind: mediaKind,
      };
      if (exerciseId === null) await createExercise(db, input);
      else await updateExercise(db, exerciseId, input);
      if (originalFile && originalFile !== mediaFile) deleteMedia(originalFile);
      router.back();
    } catch (err) {
      if (newFile) deleteMedia(newFile);
      Alert.alert('Nie udało się zapisać', String(err));
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (exerciseId === null) return;
    const plans = await countPlansUsingExercise(db, exerciseId);
    const extra = plans > 0 ? ` Zostanie też usunięte z planów (${plans}).` : '';
    Alert.alert('Usunąć ćwiczenie?', `Tej operacji nie da się cofnąć.${extra}`, [
      { text: 'Anuluj', style: 'cancel' },
      {
        text: 'Usuń',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteExercise(db, exerciseId);
            deleteMedia(originalFile);
            router.back();
          } catch (err) {
            Alert.alert('Nie udało się usunąć', String(err));
          }
        },
      },
    ]);
  }

  const previewUri =
    media?.source === 'picked' ? media.picked.uri : media?.source === 'stored' ? mediaUri(media.file) : null;

  return (
    <View style={styles.root}>
      <Stack.Screen
        options={{
          title: isNew ? 'Nowe ćwiczenie' : 'Edytuj ćwiczenie',
          headerRight: isNew
            ? undefined
            : () => (
                <Pressable onPress={confirmDelete} hitSlop={10} accessibilityLabel="Usuń ćwiczenie">
                  <Ionicons name="trash-outline" size={22} color={colors.danger} />
                </Pressable>
              ),
        }}
      />
      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: 110 + insets.bottom }]}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          {/* Media */}
          {media && previewUri ? (
            <View style={styles.mediaBox}>
              <View style={styles.mediaPreview}>
                <MediaView uri={previewUri} kind={media.kind} />
              </View>
              <View style={styles.mediaActions}>
                <SmallButton icon="image-outline" label="GIF / zdjęcie" onPress={() => choose('image')} />
                <SmallButton icon="videocam-outline" label="Wideo" onPress={() => choose('video')} />
                <SmallButton icon="close" label="Usuń" danger onPress={() => setMedia(null)} />
              </View>
            </View>
          ) : (
            <View style={styles.pickRow}>
              <PickButton icon="image-outline" title="GIF / zdjęcie" hint="z galerii" onPress={() => choose('image')} />
              <PickButton icon="videocam-outline" title="Wideo" hint="z przycinaniem" onPress={() => choose('video')} />
            </View>
          )}

          {/* Nazwa */}
          <View style={styles.field}>
            <Text style={styles.label}>Nazwa</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="np. Rozciąganie łydek przy ścianie"
              placeholderTextColor={colors.muted}
              style={styles.input}
              accessibilityLabel="Nazwa"
            />
          </View>

          {/* Typ */}
          <View style={styles.field}>
            <Text style={styles.label}>Typ</Text>
            <Segmented
              options={TYPE_ORDER.map((t) => ({ value: t, label: TYPE_META[t].label }))}
              value={type}
              onChange={setType}
            />
          </View>

          {/* Opis */}
          <View style={styles.field}>
            <Text style={styles.label}>Opis</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Jak wykonać, na co uważać"
              placeholderTextColor={colors.muted}
              style={[styles.input, styles.textarea]}
              multiline
              textAlignVertical="top"
              accessibilityLabel="Opis"
            />
          </View>

          {/* Czas / powtórzenia */}
          <View style={styles.field}>
            <Text style={styles.label}>Domyślnie</Text>
            <Segmented options={MODE_OPTIONS} value={mode} onChange={setMode} />
            <View style={{ marginTop: 4 }}>
              <AmountStepper mode={mode} value={amount} onChange={setAmount} />
            </View>
          </View>
        </ScrollView>
      )}

      {!loading && (
        <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
          <Pressable
            style={({ pressed }) => [styles.saveBtn, (pressed || saving) && { opacity: 0.7 }]}
            onPress={save}
            disabled={saving}
            accessibilityRole="button"
          >
            {saving ? (
              <ActivityIndicator color={colors.onAccent} />
            ) : (
              <Text style={styles.saveText}>Zapisz ćwiczenie</Text>
            )}
          </Pressable>
        </View>
      )}
    </View>
  );
}

type IconName = keyof typeof Ionicons.glyphMap;

function PickButton({ icon, title, hint, onPress }: { icon: IconName; title: string; hint: string; onPress: () => void }) {
  return (
    <Pressable style={({ pressed }) => [styles.pickBtn, pressed && { opacity: 0.7 }]} onPress={onPress} accessibilityRole="button">
      <Ionicons name={icon} size={30} color={colors.accent} />
      <Text style={styles.pickTitle}>{title}</Text>
      <Text style={styles.pickHint}>{hint}</Text>
    </Pressable>
  );
}

function SmallButton({
  icon,
  label,
  onPress,
  danger,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const color = danger ? colors.danger : colors.text;
  return (
    <Pressable style={({ pressed }) => [styles.smallBtn, pressed && { opacity: 0.7 }]} onPress={onPress} accessibilityRole="button">
      <Ionicons name={icon} size={18} color={color} />
      <Text style={[styles.smallBtnText, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, gap: 20 },
  pickRow: { flexDirection: 'row', gap: 12 },
  pickBtn: {
    flex: 1,
    height: 140,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pickTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  pickHint: { color: colors.muted, fontSize: 13 },
  mediaBox: { gap: 10 },
  mediaPreview: {
    height: 240,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  mediaActions: { flexDirection: 'row', gap: 8 },
  smallBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surface2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  smallBtnText: { fontSize: 13, fontWeight: '600' },
  field: { gap: 8 },
  label: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
    color: colors.text,
    fontSize: 16,
  },
  textarea: { minHeight: 96 },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: colors.bg,
  },
  saveBtn: {
    height: 54,
    borderRadius: 14,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: { color: colors.onAccent, fontSize: 16, fontWeight: '700' },
});
