import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { listExercises, type Exercise, type ExerciseType } from '../../lib/db';
import { mediaUri } from '../../lib/media';
import { colors, formatAmount, TYPE_META, TYPE_ORDER } from '../../lib/theme';

type Filter = 'all' | ExerciseType;

function exerciseWord(n: number): string {
  if (n === 1) return 'ćwiczenie';
  const last = n % 10;
  const lastTwo = n % 100;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return 'ćwiczenia';
  return 'ćwiczeń';
}

export default function ExercisesScreen() {
  const db = useSQLiteContext();
  const [items, setItems] = useState<Exercise[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  useFocusEffect(
    useCallback(() => {
      listExercises(db).then(setItems).catch(console.error);
    }, [db]),
  );

  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('pl');
    return items.filter(
      (e) =>
        (filter === 'all' || e.type === filter) &&
        (!q || e.name.toLocaleLowerCase('pl').includes(q)),
    );
  }, [items, query, filter]);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Ćwiczenia</Text>
        <Text style={styles.subtitle}>
          {items.length} {exerciseWord(items.length)} w bazie
        </Text>
        <View style={styles.search}>
          <Ionicons name="search" size={20} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Szukaj ćwiczenia"
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
            autoCorrect={false}
            clearButtonMode="while-editing"
            accessibilityLabel="Szukaj ćwiczenia"
          />
        </View>
      </View>

      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {(['all', ...TYPE_ORDER] as Filter[]).map((f) => {
            const active = f === filter;
            return (
              <Pressable
                key={f}
                onPress={() => setFilter(f)}
                style={[styles.chip, active && styles.chipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {f === 'all' ? 'Wszystkie' : TYPE_META[f].label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={visible}
        keyExtractor={(e) => String(e.id)}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => <ExerciseRow item={item} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="body-outline" size={40} color={colors.muted} />
            <Text style={styles.emptyText}>
              {items.length === 0
                ? 'Baza jest pusta. Dodaj pierwsze ćwiczenie przyciskiem +.'
                : 'Nic nie pasuje do wyszukiwania.'}
            </Text>
          </View>
        }
      />

      <Pressable
        style={styles.fab}
        onPress={() => router.push('/exercise/new')}
        accessibilityRole="button"
        accessibilityLabel="Dodaj ćwiczenie"
      >
        <Ionicons name="add" size={30} color={colors.onAccent} />
      </Pressable>
    </SafeAreaView>
  );
}

function ExerciseRow({ item }: { item: Exercise }) {
  const meta = TYPE_META[item.type];
  const mediaLabel = item.media_kind === 'video' ? 'Wideo' : item.media_kind === 'image' ? 'GIF' : null;
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
      onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: String(item.id) } })}
      accessibilityRole="button"
    >
      <View style={styles.thumb}>
        {item.media_file && item.media_kind === 'image' ? (
          <Image source={{ uri: mediaUri(item.media_file) }} style={styles.thumbImg} contentFit="cover" autoplay={false} />
        ) : (
          <Ionicons
            name={item.media_kind === 'video' ? 'play-circle-outline' : 'body-outline'}
            size={28}
            color={colors.muted}
          />
        )}
      </View>
      <View style={styles.rowText}>
        <Text style={styles.rowName} numberOfLines={1}>
          {item.name}
        </Text>
        <View style={styles.rowMeta}>
          <Text style={[styles.tag, { color: meta.fg, backgroundColor: meta.bg }]}>{meta.label}</Text>
          <Text style={styles.rowMetaText}>
            {mediaLabel ? `${mediaLabel} · ` : ''}
            {formatAmount(item.mode, item.amount)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, gap: 4 },
  title: { color: colors.text, fontSize: 28, fontWeight: '700' },
  subtitle: { color: colors.muted, fontSize: 14, marginBottom: 12 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors.surface2,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 16 },
  chips: { gap: 8, paddingHorizontal: 20, paddingBottom: 12 },
  chip: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.text, fontSize: 14, fontWeight: '500' },
  chipTextActive: { color: colors.onAccent, fontWeight: '600' },
  list: { paddingHorizontal: 20, paddingBottom: 110, gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 10,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: colors.surface3,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImg: { width: '100%', height: '100%' },
  rowText: { flex: 1, gap: 6 },
  rowName: { color: colors.text, fontSize: 15, fontWeight: '600' },
  rowMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tag: {
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  rowMetaText: { color: colors.muted, fontSize: 13 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 60, paddingHorizontal: 30 },
  emptyText: { color: colors.muted, fontSize: 15, textAlign: 'center' },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
});
