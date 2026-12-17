import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { E, F } from '../lib/dark';

/** "Programs" title with the Training / Meals switch (both tabs share it). Sits under the status bar. */
export default function ProgramsHeader({ active }: { active: 'train' | 'meals'; sub?: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={[st.wrap, { paddingTop: insets.top + 10 }]}>
      <View style={st.top}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to Food" onPress={() => (router.canGoBack() ? router.back() : router.replace('/food'))} hitSlop={10} style={st.back}>
          <Text style={st.backT}>‹</Text>
        </Pressable>
        <Text style={[st.title, { flex: 1 }]} accessibilityRole="header">{active === 'meals' ? 'Meal plan' : 'Training'}</Text>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#1a1d24', alignItems: 'center', justifyContent: 'center' },
  backT: { fontFamily: F.bold, fontSize: 26, lineHeight: 28, color: '#ffffff', marginTop: -2 },
  wrap: { paddingHorizontal: 20, paddingBottom: 12, backgroundColor: E.paper, borderBottomWidth: 1, borderBottomColor: E.hair },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { fontFamily: F.black, fontSize: 32, letterSpacing: -1.2, color: E.ink },
  seg: { flexDirection: 'row', padding: 3, borderRadius: 14, backgroundColor: E.surface, borderWidth: 1, borderColor: E.hair },
  btn: { height: 34, paddingHorizontal: 14, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: E.ink },
  btnT: { fontFamily: F.bold, fontSize: 13.5, color: E.ink },
});
