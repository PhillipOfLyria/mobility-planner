import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { exportBackup, getStats, pickBackup, restoreBackup, type BackupStats } from '../../lib/backup';
import { colors, exerciseWord } from '../../lib/theme';

function planWord(n: number): string {
  if (n === 1) return 'plan';
  const last = n % 10;
  const lastTwo = n % 100;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return 'plany';
  return 'planów';
}

function describe(s: BackupStats): string {
  return `${s.exercises} ${exerciseWord(s.exercises)}, ${s.plans} ${planWord(s.plans)}`;
}

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const [stats, setStats] = useState<BackupStats | null>(null);
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);

  const refresh = useCallback(() => {
    getStats(db).then(setStats).catch(console.error);
  }, [db]);

  useFocusEffect(refresh);

  async function onExport() {
    setBusy('export');
    try {
      await exportBackup(db);
    } catch (err) {
      Alert.alert('Nie udało się utworzyć kopii', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  }

  async function onImport() {
    setBusy('import');
    try {
      const backup = await pickBackup();
      if (!backup) {
        setBusy(null);
        return;
      }
      Alert.alert(
        'Przywrócić kopię?',
        `Kopia zawiera: ${describe(backup.stats)}.\n\nObecne ćwiczenia i plany zostaną zastąpione. Tego nie da się cofnąć, więc jeśli masz coś nowego, najpierw zrób eksport.`,
        [
          { text: 'Anuluj', style: 'cancel', onPress: () => setBusy(null) },
          {
            text: 'Przywróć',
            style: 'destructive',
            onPress: async () => {
              try {
                await restoreBackup(db, backup);
                refresh();
                Alert.alert('Gotowe', `Przywrócono: ${describe(backup.stats)}.`);
              } catch (err) {
                Alert.alert('Nie udało się przywrócić', err instanceof Error ? err.message : String(err));
              } finally {
                setBusy(null);
              }
            },
          },
        ],
      );
    } catch (err) {
      setBusy(null);
      Alert.alert('Nie udało się wczytać pliku', err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Ustawienia</Text>

        <Text style={styles.section}>Kopia zapasowa</Text>
        <View style={styles.card}>
          <Text style={styles.cardText}>
            Kopia to jeden plik .zip z ćwiczeniami, planami i wszystkimi GIF-ami i filmami. Zapisz ją w Plikach albo na
            iCloud Drive. Przyda się, gdy aplikacja zostanie usunięta, np. przy problemie z odświeżaniem w AltStore.
          </Text>
          {stats && <Text style={styles.stats}>W aplikacji: {describe(stats)}</Text>}

          <ActionButton
            icon="share-outline"
            label="Eksportuj kopię"
            primary
            loading={busy === 'export'}
            disabled={busy !== null}
            onPress={onExport}
          />
          <ActionButton
            icon="download-outline"
            label="Przywróć z pliku"
            loading={busy === 'import'}
            disabled={busy !== null}
            onPress={onImport}
          />
        </View>
        <Text style={styles.note}>Przy dużej liczbie filmów eksport może potrwać kilka sekund.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function ActionButton({
  icon,
  label,
  onPress,
  primary,
  loading,
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  primary?: boolean;
  loading?: boolean;
  disabled?: boolean;
}) {
  const fg = primary ? colors.onAccent : colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        primary ? styles.btnPrimary : styles.btnSecondary,
        (pressed || (disabled && !loading)) && { opacity: 0.6 },
      ]}
      accessibilityRole="button"
    >
      {loading ? <ActivityIndicator color={fg} /> : <Ionicons name={icon} size={20} color={fg} />}
      <Text style={[styles.btnText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, gap: 12 },
  title: { color: colors.text, fontSize: 28, fontWeight: '700', marginBottom: 8 },
  section: { color: colors.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, gap: 12 },
  cardText: { color: colors.text, fontSize: 15, lineHeight: 22 },
  stats: { color: colors.muted, fontSize: 14 },
  btn: { height: 52, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnPrimary: { backgroundColor: colors.accent },
  btnSecondary: { backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border },
  btnText: { fontSize: 16, fontWeight: '700' },
  note: { color: colors.muted, fontSize: 13, paddingHorizontal: 4 },
});
