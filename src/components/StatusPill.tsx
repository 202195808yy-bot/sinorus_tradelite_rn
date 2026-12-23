import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { THEME } from '../theme/theme';

export type PillVariant = 'primary' | 'success' | 'warning' | 'error' | 'rail' | 'sea' | 'air' | 'neutral';

interface Props {
  label: string;
  variant?: PillVariant;
}

const VARIANT_MAP: Record<PillVariant, { bg: string; fg: string }> = {
  primary: { bg: THEME.colors.highlightBg, fg: THEME.colors.primary },
  success: { bg: THEME.colors.successBg, fg: THEME.colors.success },
  warning: { bg: THEME.colors.warningBg, fg: THEME.colors.warning },
  error: { bg: THEME.colors.errorBg, fg: THEME.colors.error },
  rail: { bg: THEME.colors.railBg, fg: THEME.colors.rail },
  sea: { bg: THEME.colors.seaBg, fg: THEME.colors.sea },
  air: { bg: THEME.colors.airBg, fg: THEME.colors.air },
  neutral: { bg: THEME.colors.divider, fg: THEME.colors.textSecondary },
};

export const StatusPill: React.FC<Props> = ({ label, variant = 'primary' }) => {
  const { bg, fg } = VARIANT_MAP[variant] || VARIANT_MAP.primary;
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text style={[styles.text, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: 'flex-start' },
  text: { fontSize: 11, fontWeight: '700' },
});
