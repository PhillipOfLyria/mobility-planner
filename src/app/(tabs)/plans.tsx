import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createPlan, listPlans, type PlanSummary } from '../../lib/db';
import { colors, exerciseWord, formatDuration } from '../../lib/theme';

export default function PlansScreen() {
  const db = useSQLiteContext();
  const [plans, setPlans] = useState<PlanSummary[]>([]);

  useFocusEffect(
    useCallback(() => {
      listPlans(db).then(setPlans).catch(console.error);
    }, [db]),
  );

  async function addPlan() {
    try {
      const id = await createPlan(db, 'Nowy plan');
      router.push({ pathname: '/plan/[id]', params: { id: String(id), fresh: '1' } });
    } catch (err) {
      Alert.alert('Nie udało się utworzyć planu', String(err));
    }
  }

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Plany</Text>
        <Text style={styles.subtitle}>Zestawy ćwiczeń do powtarzania</Text>
      </View>

      <FlatList
        data={plans}
        keyExtractor={(p) => String(p.id)}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}
            onPress={() => router.push({ pathname: '/plan/[id]', params: { id: String(item.id) } })}
            accessibilityRole="button"
          >
            <View style={styles.cardIcon}>
              <Ionicons name="clipboard-outline" size={24} color={colors.accent} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.cardName} numberOfLines={1}>
                {item.name}
              </Text>
              <Text style={styles.cardMeta}>
                {item.item_count} {exerciseWord(item.item_count)}
                {item.item_count > 0 ? ` · ${formatDuration(item.est_seconds)}` : ''}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.muted} />
          </Pressable>
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="clipboard-outline" size={40} color={colors.muted} />
            <Text style={styles.emptyText}>
              Nie masz jeszcze planów. Utwórz pierwszy, np. "Codzienne rozciąganie", przyciskiem +.
            </Text>
          </View>
        }
      />

      <Pressable style={styles.fab} onPress={addPlan} accessibilityRole="button" accessibilityLabel="Nowy plan">
        <Ionicons name="add" size={30} color={colors.onAccent} />
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, gap: 4 },
  title: { color: colors.text, fontSize: 28, fontWeight: '700' },
  subtitle: { color: colors.muted, fontSize: 14 },
  list: { paddingHorizontal: 20, paddingBottom: 110, gap: 10 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  cardIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.surface3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardName: { color: colors.text, fontSize: 16, fontWeight: '600' },
  cardMeta: { color: colors.muted, fontSize: 13 },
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
