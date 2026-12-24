import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { getRoleLabel } from '../i18n/translations';
import { THEME } from '../theme/theme';
import { Lang, UserRole } from '../types/models';

interface Props {
  ucCode: string;
  role: UserRole;
  lang: Lang;
  allowedZh: string;
  allowedRu: string;
}

export const AccessDeniedCard: React.FC<Props> = ({ ucCode, role, lang, allowedZh, allowedRu }) => {
  const isZh = lang === 'zh';
  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <Text style={styles.title}>
          🔒 {isZh ? `无权访问此功能 (${ucCode})` : `Доступ ограничен (${ucCode})`}
        </Text>
        <Text style={styles.body}>
          {isZh
            ? `当前登录角色为「${getRoleLabel(role, lang)}」。根据系统用例权限矩阵，${ucCode} 仅限：${allowedZh}。`
            : `Ваша роль: ${getRoleLabel(role, lang)}. Согласно матрице RBAC (${ucCode}), доступ открыт только для: ${allowedRu}.`}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { padding: 20 },
  card: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 14,
    padding: 16,
    gap: 8,
  },
  title: { fontSize: 15, fontWeight: '800', color: THEME.colors.error },
  body: { fontSize: 13, lineHeight: 20, color: THEME.colors.textSecondary },
});
