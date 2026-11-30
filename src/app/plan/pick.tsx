import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addPlanItems, listExercises, listPlanItems, type Exercise } from '../../lib/db';
import { colors, exerciseWord, formatAmount, TYPE_META } from '../../lib/theme';

export default function PickExercisesScreen() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { planId } = useLocalSearchParams<{ planId: string }>();
  const pid = Number(planId);

  const [all, setAll] = useState<Exercise[]>([]);
  const [inPlan, setInPlan] = useState<Set<number>>(new Set());
  const [selected, setSelected] = useState<number[]>([]);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([listExercises(db), listPlanItems(db, pid)])
      .then(([ex, items]) => {
        setAll(ex);
        setInPlan(new Set(items.map((i) => i.exercise_id)));
      })
      .catch((err) => Alert.alert('Błąd odczytu', String(err)));
  }, [db, pid]);

  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('pl');
    return q ? all.filter((e) => e.name.toLocaleLowerCase('pl').includes(q)) : all;
  }, [all, query]);

  function toggle(id: number) {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  async function add() {
    if (selected.length === 0) return;
    setSaving(true);
    try {
      // Kolejność dodania = kolejność zaznaczania.
      await addPlanItems(db, pid, selected);
      router.back();
    } catch (err) {
      setSaving(false);
      Alert.alert('Nie udało się dodać', String(err));
    }
  }

  return (
    <View style={styles.root}>
      <Stack.Screen options={{ title: 'Dodaj z bazy' }} />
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

      <FlatList
        data={visible}
        keyExtractor={(e) => String(e.id)}
        contentContainerStyle={[styles.list, { paddingBottom: 110 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => {
          const order = selected.indexOf(item.id);
          const isSel = order >= 0;
          const meta = TYPE_META[item.type];
          return (
            <Pressable
              onPress={() => toggle(item.id)}
              style={[styles.row, isSel && styles.rowSel]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isSel }}
            >
              <View style={[styles.check, isSel && styles.checkSel]}>
                {isSel && <Text style={styles.checkText}>{order + 1}</Text>}
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.meta}>
                  <Text style={{ color: meta.fg }}>{meta.label}</Text>
                  {` · ${formatAmount(item.mode, item.amount)}`}
                  {inPlan.has(item.id) ? ' · już w planie' : ''}
                </Text>
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {all.length === 0 ? 'Baza ćwiczeń jest pusta. Najpierw dodaj ćwiczenia w zakładce Ćwiczenia.' : 'Nic nie pasuje.'}
          </Text>
        }
      />

      <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
        <Pressable
          style={[styles.addBtn, (selected.length === 0 || saving) && { opacity: 0.5 }]}
          onPress={add}
          disabled={selected.length === 0 || saving}
          accessibilityRole="button"
        >
          <Text style={styles.addText}>
            {selected.length === 0
              ? 'Zaznacz ćwiczenia'
              : `Dodaj ${selected.length} ${exerciseWord(selected.length)}`}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    marginHorizontal: 20,
    marginTop: 8,
    marginBottom: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors.surface2,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 16 },
  list: { paddingHorizontal: 20, gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  rowSel: { borderColor: colors.accent },
  check: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkSel: { backgroundColor: colors.accent, borderColor: colors.accent },
  checkText: { color: colors.onAccent, fontSize: 13, fontWeight: '700' },
  name: { color: colors.text, fontSize: 15, fontWeight: '600' },
  meta: { color: colors.muted, fontSize: 13 },
  empty: { color: colors.muted, fontSize: 15, textAlign: 'center', paddingTop: 40, paddingHorizontal: 20 },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: colors.bg,
  },
  addBtn: {
    height: 54,
    borderRadius: 14,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { color: colors.onAccent, fontSize: 16, fontWeight: '700' },
});
