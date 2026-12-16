import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { E, F } from '../lib/theme';
import { SLOTS, SLOT_NAME, sized, type MealSlot, type Per } from '../lib/food';
import { FoodThumb } from './FoodTiles';
import { picFor } from '../lib/foodMatch';

export type SheetFood = { name: string; brand?: string | null; serving?: string | null; per: Per; img?: string | null; note?: string | null; qty?: number };

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const STEPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4];

/**
 * One food, up close: how many servings, which meal, and its numbers. Logs a new food, or edits
 * (and deletes) one already in the log.
 */
export default function FoodSheet({ food, meal, open, mode = 'add', busy, failed, onSave, onDelete, onRetry, onClose }: {
  food: SheetFood | null; meal: MealSlot; open: boolean; mode?: 'add' | 'edit'; busy?: boolean; failed?: string | null;
  onSave: (qty: number, meal: MealSlot, fixed?: Per) => void; onDelete?: () => void; onRetry?: () => void; onClose: () => void;
}) {
  const [qty, setQty] = useState(1);
  const [txt, setTxt] = useState('1');
  const [slot, setSlot] = useState<MealSlot>(meal);
  const [fix, setFix] = useState<null | { kcal: string; protein: string; carbs: string; fat: string }>(null);
  useEffect(() => { if (open && food) { const q = food.qty || 1; setQty(q); setTxt(String(q)); setSlot(meal); setFix(null); } }, [open, food?.name]);
  if (!food) return null;
  const base = sized(food.per, qty);
  const fn = (v: string, d: number | null | undefined) => (v === '' ? d ?? null : Number(v) || 0);
  const n = fix ? { ...base, kcal: fn(fix.kcal, base.kcal) || 0, protein: fn(fix.protein, base.protein) || 0, carbs: fn(fix.carbs, base.carbs), fat: fn(fix.fat, base.fat) } : base;
  const save = () => onSave(qty, slot, fix ? { ...food.per, kcal: n.kcal / qty, protein: n.protein / qty, carbs: n.carbs != null ? n.carbs / qty : null, fat: n.fat != null ? n.fat / qty : null } : undefined);
  const set = (q: number) => { const v = Math.max(0.25, Math.round(q * 100) / 100); setQty(v); setTxt(String(v)); };
  const pic = food.img ? null : picFor(food.name);

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={st.dim} onPress={onClose} accessibilityLabel="Close" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.wrap} pointerEvents="box-none">
        <View style={st.sheet}>
          <View style={st.grab} />
          <ScrollView contentContainerStyle={{ gap: 18, paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
            <View style={st.head}>
              {food.img ? <Image source={{ uri: food.img }} style={st.img} /> : <FoodThumb {...pic!} size={56} />}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={st.name} numberOfLines={3}>{food.name}</Text>
                {!!(food.brand || food.serving) && <Text style={st.sub}>{[food.brand, food.serving && `1 serving = ${food.serving}`].filter(Boolean).join(' · ')}</Text>}
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={10} style={st.x}>
                <Svg width={12} height={12} viewBox="0 0 24 24"><Path d="M6 6l12 12M18 6L6 18" stroke={E.ink} strokeWidth={3} strokeLinecap="round" /></Svg>
              </Pressable>
            </View>

            {failed ? (
              <View style={st.fail}>
                <Text style={st.failT}>{failed}</Text>
                {!!onRetry && <Pressable accessibilityRole="button" onPress={onRetry} style={st.retry}><Text style={st.retryT}>Try again</Text></Pressable>}
              </View>
            ) : (
              <>
                <View style={st.big}>
                  <Text style={st.bigN}>{fmt(n.kcal)}</Text>
                  <Text style={st.bigL}>calories</Text>
                </View>
                <View style={st.macros}>
                  <Macro label="Protein" v={n.protein} unit="g" color={E.red} />
                  <Macro label="Carbs" v={n.carbs} unit="g" color="#d79a2b" />
                  <Macro label="Fat" v={n.fat} unit="g" color="#6b7ae0" />
                </View>
                {fix ? (
                  <View style={{ gap: 8 }}>
                    <Text style={st.label}>Your numbers (for {qty === 1 ? '1 serving' : `${qty} servings`})</Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {(['kcal', 'protein', 'carbs', 'fat'] as const).map((k) => (
                        <View key={k} style={{ flex: 1, gap: 4 }}>
                          <Text style={st.fixL}>{k === 'kcal' ? 'Calories' : k[0].toUpperCase() + k.slice(1) + ' g'}</Text>
                          <TextInput value={fix[k]} onChangeText={(t) => setFix({ ...fix, [k]: t.replace(/[^\d.]/g, '') })} keyboardType="decimal-pad" style={st.fixIn} accessibilityLabel={k} />
                        </View>
                      ))}
                    </View>
                  </View>
                ) : (
                  <Pressable accessibilityRole="button" onPress={() => setFix({ kcal: String(base.kcal), protein: String(base.protein), carbs: base.carbs != null ? String(base.carbs) : '', fat: base.fat != null ? String(base.fat) : '' })}>
                    <Text style={st.fixLink}>Numbers off? Enter them from the label</Text>
                  </Pressable>
                )}
                {(n.fiber != null || n.sugar != null || n.sodium != null) && (
                  <View style={st.extra}>
                    {n.fiber != null && <Text style={st.extraT}>Fiber {fmt(n.fiber)} g</Text>}
                    {n.sugar != null && <Text style={st.extraT}>Sugar {fmt(n.sugar)} g</Text>}
                    {n.sodium != null && <Text style={st.extraT}>Sodium {fmt(n.sodium)} mg</Text>}
                  </View>
                )}

                <View style={{ gap: 10 }}>
                  <Text style={st.label}>Servings</Text>
                  <View style={st.qtyRow}>
                    <Pressable accessibilityRole="button" accessibilityLabel="Fewer servings" onPress={() => set(qty <= 1 ? qty - 0.25 : qty - 0.5)} style={st.step}><Text style={st.stepT}>−</Text></Pressable>
                    <TextInput value={txt} onChangeText={(t) => { const c = t.replace(/[^\d.]/g, ''); setTxt(c); const v = Number(c); if (v > 0) setQty(v); }}
                      keyboardType="decimal-pad" style={st.qtyIn} accessibilityLabel="Servings" selectTextOnFocus />
                    <Pressable accessibilityRole="button" accessibilityLabel="More servings" onPress={() => set(qty < 1 ? qty + 0.25 : qty + 0.5)} style={st.step}><Text style={st.stepT}>+</Text></Pressable>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {STEPS.map((s) => (
                      <Pressable key={s} accessibilityRole="button" onPress={() => set(s)} style={[st.chip, qty === s && st.chipOn]}>
                        <Text style={[st.chipT, qty === s && { color: '#fff' }]}>{s === 0.25 ? '¼' : s === 0.5 ? '½' : s === 0.75 ? '¾' : String(s)}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>

                <View style={{ gap: 10 }}>
                  <Text style={st.label}>Meal</Text>
                  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                    {SLOTS.map((s) => (
                      <Pressable key={s} accessibilityRole="button" accessibilityState={{ selected: slot === s }} onPress={() => setSlot(s)} style={[st.chip, slot === s && st.chipOn]}>
                        <Text style={[st.chipT, slot === s && { color: '#fff' }]}>{SLOT_NAME[s]}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
                {!!food.note && <Text style={st.note}>{food.note}</Text>}
              </>
            )}
          </ScrollView>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            {mode === 'edit' && !!onDelete && (
              <Pressable accessibilityRole="button" onPress={onDelete} style={st.del}><Text style={st.delT}>Delete</Text></Pressable>
            )}
            {!failed && (
              <Pressable accessibilityRole="button" disabled={busy} onPress={save} style={[st.go, busy && { opacity: 0.6 }]}>
                {busy ? <ActivityIndicator color="#fff" /> : <Text style={st.goT}>{mode === 'edit' ? 'Save' : '+ Log'}</Text>}
              </Pressable>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const Macro = ({ label, v, unit, color }: { label: string; v: number | null | undefined; unit: string; color: string }) => (
  <View style={st.macro}>
    <View style={[st.dot, { backgroundColor: color }]} />
    <Text style={st.macroV}>{v == null ? '–' : fmt(v)}<Text style={st.macroU}> {unit}</Text></Text>
    <Text style={st.macroL}>{label}</Text>
  </View>
);

const st = StyleSheet.create({
  dim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(16,23,42,0.45)' },
  wrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '88%', backgroundColor: E.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28, gap: 14 },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: E.hair, marginBottom: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  img: { width: 56, height: 56, borderRadius: 14, backgroundColor: E.soft },
  name: { fontFamily: F.xbold, fontSize: 19, letterSpacing: -0.4, color: E.ink },
  sub: { fontFamily: F.medium, fontSize: 13, color: E.sub, marginTop: 3 },
  x: { width: 32, height: 32, borderRadius: 16, backgroundColor: E.paper, alignItems: 'center', justifyContent: 'center' },
  big: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  bigN: { fontFamily: F.black, fontSize: 44, letterSpacing: -1.6, color: E.ink, fontVariant: ['tabular-nums'] },
  bigL: { fontFamily: F.semi, fontSize: 15, color: E.sub },
  macros: { flexDirection: 'row', gap: 10 },
  macro: { flex: 1, padding: 12, borderRadius: 16, backgroundColor: E.paper, gap: 2 },
  dot: { width: 8, height: 8, borderRadius: 4, marginBottom: 4 },
  macroV: { fontFamily: F.xbold, fontSize: 18, color: E.ink, fontVariant: ['tabular-nums'] },
  macroU: { fontFamily: F.semi, fontSize: 13, color: E.sub },
  macroL: { fontFamily: F.semi, fontSize: 12, color: E.sub },
  extra: { flexDirection: 'row', gap: 14, flexWrap: 'wrap' },
  extraT: { fontFamily: F.semi, fontSize: 13, color: E.sub },
  label: { fontFamily: F.bold, fontSize: 11, letterSpacing: 1.2, color: E.faint, textTransform: 'uppercase' },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  step: { width: 48, height: 48, borderRadius: 24, backgroundColor: E.paper, alignItems: 'center', justifyContent: 'center' },
  stepT: { fontFamily: F.bold, fontSize: 24, color: E.ink, marginTop: -2 },
  qtyIn: { flex: 1, minWidth: 0, width: 10, height: 48, borderRadius: 14, borderWidth: 1, borderColor: E.hair, textAlign: 'center', fontFamily: F.xbold, fontSize: 20, color: E.ink, outlineWidth: 0 } as any,
  chip: { height: 38, minWidth: 44, paddingHorizontal: 14, borderRadius: 19, backgroundColor: E.paper, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: E.ink },
  chipT: { fontFamily: F.bold, fontSize: 14, color: E.ink },
  fixL: { fontFamily: F.semi, fontSize: 11.5, color: E.sub },
  fixIn: { height: 44, borderRadius: 12, borderWidth: 1, borderColor: E.hair, backgroundColor: E.paper, textAlign: 'center', fontFamily: F.bold, fontSize: 16, color: E.ink, outlineWidth: 0 } as any,
  fixLink: { fontFamily: F.semi, fontSize: 13.5, color: E.ink, textDecorationLine: 'underline' },
  note: { fontFamily: F.medium, fontSize: 13, lineHeight: 19, color: E.sub },
  fail: { padding: 14, borderRadius: 16, backgroundColor: '#fdecea', gap: 10 },
  failT: { fontFamily: F.semi, fontSize: 14, lineHeight: 20, color: E.ink },
  retry: { alignSelf: 'flex-start', height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: E.ink, justifyContent: 'center' },
  retryT: { fontFamily: F.bold, fontSize: 14, color: '#fff' },
  go: { flex: 1, height: 54, borderRadius: 27, backgroundColor: E.ink, alignItems: 'center', justifyContent: 'center' },
  goT: { fontFamily: F.bold, fontSize: 17, color: '#fff' },
  del: { height: 54, paddingHorizontal: 22, borderRadius: 27, backgroundColor: E.paper, alignItems: 'center', justifyContent: 'center' },
  delT: { fontFamily: F.bold, fontSize: 16, color: E.red },
});
