import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useApp } from '../context/AppContext';
import { useT } from '../i18n/translations';
import { THEME } from '../theme/theme';

interface Props {
  title: string;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
}

export const HeaderBar: React.FC<Props> = ({ title, onBack, rightSlot }) => {
  const { lang, toggleLang } = useApp();
  const t = useT(lang);

  return (
    <View style={styles.bar}>
      {onBack ? (
        <Pressable style={styles.backBtn} onPress={onBack}>
          <Text style={styles.backText}>← {t.common.back}</Text>
        </Pressable>
      ) : null}
      <Text
        style={[styles.title, onBack ? { textAlign: 'center' } : { textAlign: 'left' }]}
        numberOfLines={1}
      >
        {title}
      </Text>
      {rightSlot !== undefined ? (
        rightSlot
      ) : (
        <Pressable style={styles.langPill} onPress={toggleLang}>
          <Text style={styles.langText}>{t.common.switchLang}</Text>
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: THEME.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  title: { flex: 1, fontSize: 17, fontWeight: '800', color: THEME.colors.text },
  backBtn: { minHeight: 40, justifyContent: 'center', paddingRight: 4 },
  backText: { fontSize: 14, fontWeight: '700', color: THEME.colors.primary },
  langPill: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: THEME.colors.highlightBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langText: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
});
