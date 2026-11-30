import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../../lib/theme';

export default function PlansScreen() {
  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <Text style={styles.title}>Plany</Text>
      <View style={styles.empty}>
        <Ionicons name="construct-outline" size={40} color={colors.muted} />
        <Text style={styles.emptyText}>Plany pojawią się w etapie 2.</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20 },
  title: { color: colors.text, fontSize: 28, fontWeight: '700', marginTop: 12 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  emptyText: { color: colors.muted, fontSize: 15 },
});
