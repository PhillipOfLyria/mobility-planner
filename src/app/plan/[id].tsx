import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import ReorderableList, {
  reorderItems,
  useIsActive,
  useReorderableDrag,
  type ReorderableListReorderEvent,
} from 'react-native-reorderable-list';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AmountStepper, DEFAULT_AMOUNT, MODE_OPTIONS, Segmented } from '../../components/ui';
import {
  deletePlan,
  duplicatePlan,
  estimateSeconds,
  getPlan,
  listPlanItems,
  removePlanItem,
  reorderPlanItems,
  updatePlan,
  updatePlanItem,
  type Mode,
  type Plan,
  type PlanItem,
} from '../../lib/db';
import { colors, exerciseWord, formatAmount, formatDuration } from '../../lib/theme';

export default function PlanEditorScreen() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const planId = Number(id);

  const [plan, setPlan] = useState<Plan | null>(null);
  const [name, setName] = useState('');
  const [items, setItems] = useState<PlanItem[]>([]);
  const [editing, setEditing] = useState<PlanItem | null>(null);

  const load = useCallback(async () => {
    const p = await getPlan(db, planId);
    if (!p) {
      router.back();
      return;
    }
    setPlan(p);
    setName((current) => current || p.name);
    setItems(await listPlanItems(db, planId));
  }, [db, planId]);

  useFocusEffect(
    useCallback(() => {
      load().catch((err) => Alert.alert('Błąd odczytu', String(err)));
    }, [load]),
  );

  async function saveName() {
    const trimmed = name.trim() || 'Bez nazwy';
    setName(trimmed);
    if (plan && trimmed !== plan.name) {
      await updatePlan(db, planId, { name: trimmed });
      setPlan({ ...plan, name: trimmed });
    }
  }

  async function changeRest(delta: number) {
    if (!plan) return;
    const rest = Math.min(120, Math.max(0, plan.rest_seconds + delta));
    setPlan({ ...plan, rest_seconds: rest });
    await updatePlan(db, planId, { rest_seconds: rest });
  }

  async function onReorder({ from, to }: ReorderableListReorderEvent) {
    const next = reorderItems(items, from, to);
    setItems(next);
    try {
      await reorderPlanItems(db, next.map((i) => i.id));
    } catch (err) {
      Alert.alert('Nie udało się zapisać kolejności', String(err));
      load();
    }
  }

  async function saveItem(item: PlanItem, mode: Mode, amount: number) {
    setEditing(null);
    setItems((all) => all.map((i) => (i.id === item.id ? { ...i, mode, amount } : i)));
    await updatePlanItem(db, item.id, mode, amount);
  }

  async function removeItem(item: PlanItem) {
    setEditing(null);
    setItems((all) => all.filter((i) => i.id !== item.id));
    await removePlanItem(db, item.id);
  }

  async function duplicate() {
    const newId = await duplicatePlan(db, planId);
    if (newId) router.replace({ pathname: '/plan/[id]', params: { id: String(newId) } });
  }

  function confirmDelete() {
    Alert.alert('Usunąć plan?', 'Ćwiczenia zostaną w bazie, zniknie tylko plan.', [
      { text: 'Anuluj', style: 'cancel' },
      {
        text: 'Usuń',
        style: 'destructive',
        onPress: async () => {
          await deletePlan(db, planId);
          router.back();
        },
      },
    ]);
  }

  function start() {
    router.push({ pathname: '/workout/[planId]', params: { planId: String(planId) } });
  }

  const rest = plan?.rest_seconds ?? 5;
  const est = estimateSeconds(items, rest);

  return (
    <View style={styles.root}>
      <Stack.Screen
        options={{
          title: '',
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 20 }}>
              <Pressable onPress={duplicate} hitSlop={10} accessibilityLabel="Duplikuj plan">
                <Ionicons name="copy-outline" size={22} color={colors.text} />
              </Pressable>
              <Pressable onPress={confirmDelete} hitSlop={10} accessibilityLabel="Usuń plan">
                <Ionicons name="trash-outline" size={22} color={colors.danger} />
              </Pressable>
            </View>
          ),
        }}
      />

      <ReorderableList
        data={items}
        onReorder={onReorder}
        keyExtractor={(i) => String(i.id)}
        renderItem={({ item, index }) => (
          <PlanRow item={item} index={index} onPress={() => setEditing(item)} />
        )}
        contentContainerStyle={[styles.list, { paddingBottom: 110 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <TextInput
              value={name}
              onChangeText={setName}
              onEndEditing={saveName}
              style={styles.nameInput}
              placeholder="Nazwa planu"
              placeholderTextColor={colors.muted}
              autoFocus={fresh === '1'}
              selectTextOnFocus={fresh === '1'}
              returnKeyType="done"
              accessibilityLabel="Nazwa planu"
            />
            <Text style={styles.subtitle}>
              {items.length} {exerciseWord(items.length)}
              {items.length > 0 ? ` · ${formatDuration(est)}` : ''}
            </Text>

            <View style={styles.restRow}>
              <Text style={styles.restLabel}>Przerwa między ćwiczeniami</Text>
              <View style={styles.restControls}>
                <Pressable style={styles.restBtn} onPress={() => changeRest(-5)} accessibilityLabel="Krótsza przerwa">
                  <Ionicons name="remove" size={18} color={colors.text} />
                </Pressable>
                <Text style={styles.restValue}>{rest} s</Text>
                <Pressable style={styles.restBtn} onPress={() => changeRest(5)} accessibilityLabel="Dłuższa przerwa">
                  <Ionicons name="add" size={18} color={colors.text} />
                </Pressable>
              </View>
            </View>
            {items.length > 1 && (
              <Text style={styles.hint}>Przytrzymaj uchwyt po lewej i przeciągnij, żeby zmienić kolejność.</Text>
            )}
          </View>
        }
        ListFooterComponent={
          <Pressable
            style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.7 }]}
            onPress={() => router.push({ pathname: '/plan/pick', params: { planId: String(planId) } })}
            accessibilityRole="button"
          >
            <Ionicons name="add" size={20} color={colors.accent} />
            <Text style={styles.addText}>Dodaj ćwiczenie z bazy</Text>
          </Pressable>
        }
      />

      <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
        <Pressable
          style={({ pressed }) => [styles.startBtn, (pressed || items.length === 0) && { opacity: 0.5 }]}
          onPress={start}
          disabled={items.length === 0}
          accessibilityRole="button"
        >
          <Ionicons name="play" size={20} color={colors.onAccent} />
          <Text style={styles.startText}>Start</Text>
        </Pressable>
      </View>

      <ItemSheet
        item={editing}
        onClose={() => setEditing(null)}
        onSave={saveItem}
        onRemove={removeItem}
      />
    </View>
  );
}

function PlanRow({ item, index, onPress }: { item: PlanItem; index: number; onPress: () => void }) {
  const drag = useReorderableDrag();
  const active = useIsActive();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={drag}
      disabled={active}
      style={[styles.row, active && styles.rowActive]}
      accessibilityRole="button"
      accessibilityHint="Dotknij, żeby zmienić czas lub powtórzenia"
    >
      <Pressable onPressIn={drag} style={styles.handle} hitSlop={6} accessibilityLabel="Przeciągnij, żeby zmienić kolejność">
        <Ionicons name="reorder-three" size={24} color={colors.muted} />
      </Pressable>
      <View style={styles.indexBox}>
        <Text style={styles.indexText}>{index + 1}</Text>
      </View>
      <Text style={styles.rowName} numberOfLines={1}>
        {item.name}
      </Text>
      <View style={styles.valuePill}>
        <Text style={styles.valueText}>{formatAmount(item.mode, item.amount)}</Text>
      </View>
    </Pressable>
  );
}

function ItemSheet({
  item,
  onClose,
  onSave,
  onRemove,
}: {
  item: PlanItem | null;
  onClose: () => void;
  onSave: (item: PlanItem, mode: Mode, amount: number) => void;
  onRemove: (item: PlanItem) => void;
}) {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>('time');
  const [amount, setAmount] = useState(30);
  const [shownFor, setShownFor] = useState<number | null>(null);

  // Przy otwarciu dla nowego elementu wczytaj jego wartości.
  if (item && shownFor !== item.id) {
    setShownFor(item.id);
    setMode(item.mode);
    setAmount(item.amount);
  }
  if (!item && shownFor !== null) setShownFor(null);

  function switchMode(m: Mode) {
    if (!item) return;
    setMode(m);
    setAmount(m === item.mode ? item.amount : DEFAULT_AMOUNT[m]);
  }

  return (
    <Modal visible={!!item} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={styles.sheetWrap}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Zamknij" />
        {item && (
          <View style={[styles.sheet, { paddingBottom: 20 + insets.bottom }]}>
            <View style={styles.grabber} />
            <Text style={styles.sheetTitle} numberOfLines={2}>
              {item.name}
            </Text>
            <Text style={styles.sheetHint}>Ustawienie tylko dla tego planu. Ćwiczenie w bazie się nie zmieni.</Text>
            <Segmented options={MODE_OPTIONS} value={mode} onChange={switchMode} />
            <AmountStepper mode={mode} value={amount} onChange={setAmount} />
            <View style={styles.sheetButtons}>
              <Pressable style={styles.removeBtn} onPress={() => onRemove(item)} accessibilityRole="button">
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
                <Text style={styles.removeText}>Usuń z planu</Text>
              </Pressable>
              <Pressable style={styles.sheetSave} onPress={() => onSave(item, mode, amount)} accessibilityRole="button">
                <Text style={styles.sheetSaveText}>Zapisz</Text>
              </Pressable>
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  list: { paddingHorizontal: 20, gap: 8 },
  headerBlock: { gap: 6, marginBottom: 8 },
  nameInput: { color: colors.text, fontSize: 26, fontWeight: '700', padding: 0 },
  subtitle: { color: colors.muted, fontSize: 14, marginBottom: 10 },
  restRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 14,
    paddingRight: 6,
    height: 56,
    borderRadius: 14,
    backgroundColor: colors.surface2,
  },
  restLabel: { color: colors.text, fontSize: 14, fontWeight: '500', flex: 1 },
  restControls: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  restBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: colors.surface3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restValue: { color: colors.accent, fontSize: 15, fontWeight: '700', minWidth: 44, textAlign: 'center' },
  hint: { color: colors.muted, fontSize: 12, marginTop: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 64,
    paddingRight: 14,
    paddingLeft: 4,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  rowActive: { backgroundColor: colors.surface3 },
  handle: { width: 40, height: 56, alignItems: 'center', justifyContent: 'center' },
  indexBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.surface3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indexText: { color: colors.muted, fontSize: 14, fontWeight: '700' },
  rowName: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '600' },
  valuePill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: colors.surface3 },
  valueText: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    marginTop: 4,
  },
  addText: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: colors.bg,
  },
  startBtn: {
    flexDirection: 'row',
    gap: 8,
    height: 54,
    borderRadius: 14,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startText: { color: colors.onAccent, fontSize: 16, fontWeight: '700' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 16,
  },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong },
  sheetTitle: { color: colors.text, fontSize: 20, fontWeight: '700' },
  sheetHint: { color: colors.muted, fontSize: 13, marginTop: -8 },
  sheetButtons: { flexDirection: 'row', gap: 10, marginTop: 4 },
  removeBtn: {
    flexDirection: 'row',
    gap: 6,
    height: 52,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeText: { color: colors.danger, fontSize: 15, fontWeight: '600' },
  sheetSave: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetSaveText: { color: colors.onAccent, fontSize: 16, fontWeight: '700' },
});
