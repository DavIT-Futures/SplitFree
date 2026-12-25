import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';

import { formatAmount } from '@/money/money';
import { lang } from '@/i18n';
import { colors, radius, space } from '@/theme';

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Button({ title, onPress, kind = 'primary', danger, disabled }: { title: string; onPress: () => void; kind?: 'primary' | 'secondary'; danger?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [s.button, kind === 'secondary' && s.buttonSecondary, danger && (kind === 'secondary' ? { borderColor: colors.error } : { backgroundColor: colors.error }), (pressed || disabled) && { opacity: 0.6 }]}
      accessibilityRole="button"
    >
      <Text style={[s.buttonText, kind === 'secondary' && { color: danger ? colors.error : colors.accent }, danger && kind === 'primary' && { color: '#FFFFFF' }]}>{title}</Text>
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ marginBottom: space.m }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.muted} style={s.input} {...props} />
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, selected && s.chipSelected]} accessibilityState={{ selected }}>
      <Text style={[s.chipText, selected && { color: colors.onAccent }]}>{label}</Text>
    </Pressable>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text style={s.section}>{children}</Text>;
}

/** Amount coloured by sign: green when others owe me, red when I owe. */
export function Amount({ value, currency, signed, style }: { value: number; currency: string; signed?: boolean; style?: object }) {
  const color = !signed || value === 0 ? colors.text : value > 0 ? colors.positive : colors.negative;
  return <Text style={[{ color, fontWeight: '600', fontVariant: ['tabular-nums'] }, style]}>{formatAmount(value, currency, lang)}</Text>;
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.l, paddingBottom: 96 },
  card: { backgroundColor: colors.surface, borderRadius: radius.l, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, padding: space.l, marginBottom: space.m },
  text: { color: colors.text, fontSize: 16 },
  muted: { color: colors.muted, fontSize: 14 },
  title: { color: colors.text, fontSize: 18, fontWeight: '600' },
  section: { color: colors.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: space.l, marginBottom: space.s },
  label: { color: colors.muted, fontSize: 13, marginBottom: space.xs },
  input: { color: colors.text, fontSize: 16, backgroundColor: colors.surface, borderRadius: radius.m, borderWidth: 1, borderColor: colors.border, paddingHorizontal: space.m, paddingVertical: 10 },
  button: { backgroundColor: colors.accent, borderRadius: radius.m, paddingVertical: 14, alignItems: 'center', marginTop: space.s },
  buttonSecondary: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.accent },
  buttonText: { color: colors.onAccent, fontSize: 16, fontWeight: '600' },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 8, marginRight: space.s, marginBottom: space.s },
  chipSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.text, fontSize: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fab: { position: 'absolute', right: space.l, bottom: space.xl, backgroundColor: colors.accent, borderRadius: 28, height: 56, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', elevation: 4 },
  fabText: { color: colors.onAccent, fontSize: 16, fontWeight: '600', marginLeft: 6 },
  empty: { color: colors.muted, fontSize: 15, textAlign: 'center', marginTop: 48, lineHeight: 22 },
});
