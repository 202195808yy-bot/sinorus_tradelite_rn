import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, Alert, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { useT } from '../i18n/translations';
import { THEME } from '../theme/theme';

export const LoginScreen: React.FC = () => {
  const { lang, toggleLang, setIsLoggedIn } = useApp();
  const t = useT(lang);
  const [email, setEmail] = useState('i.ivanov@company.ru');
  const [password, setPassword] = useState('••••••••••');

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.wrap}>
        <View style={styles.logo}>
          <Text style={styles.logoText}>RU·CN</Text>
        </View>
        <Text style={styles.title}>{t.appName}</Text>
        <Text style={styles.sub}>{t.appSub}</Text>

        <View style={styles.card}>
          <Text style={styles.label}>{t.login.emailLabel}</Text>
          <TextInput style={styles.input} value={email} onChangeText={setEmail} />

          <Text style={styles.label}>{t.login.passwordLabel}</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />

          <Pressable style={styles.primaryBtn} onPress={() => setIsLoggedIn(true)}>
            <Text style={styles.primaryText}>{t.login.submit}</Text>
          </Pressable>

          <Pressable
            style={styles.outlineBtn}
            onPress={() => {
              Alert.alert(t.login.biometricOk, t.login.biometricMsg);
              setIsLoggedIn(true);
            }}
          >
            <Text style={styles.outlineText}>{t.login.biometric}</Text>
          </Pressable>
        </View>

        <Pressable style={styles.langBtn} onPress={toggleLang}>
          <Text style={styles.outlineText}>
            {lang === 'zh' ? '切换为 Русский' : 'Переключить на 中文'}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: THEME.colors.background },
  wrap: { flex: 1, justifyContent: 'center', padding: 20 },
  logo: {
    width: 60,
    height: 60,
    borderRadius: 16,
    backgroundColor: THEME.colors.primary,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  logoText: { color: '#FFF', fontWeight: '800', fontSize: 15 },
  title: { fontSize: 22, fontWeight: '800', textAlign: 'center', color: THEME.colors.text },
  sub: { fontSize: 13, textAlign: 'center', color: THEME.colors.textSecondary, marginBottom: 20 },
  card: {
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.radius.md,
    padding: 16,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    gap: 10,
  },
  label: { fontSize: 13, fontWeight: '600', color: THEME.colors.textSecondary },
  input: {
    minHeight: THEME.touchMin,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radius.sm,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  primaryBtn: {
    minHeight: THEME.touchMin,
    backgroundColor: THEME.colors.primary,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  outlineBtn: {
    minHeight: THEME.touchMin,
    borderWidth: 1,
    borderColor: THEME.colors.primary,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineText: { color: THEME.colors.primary, fontSize: 14, fontWeight: '600' },
  langBtn: { marginTop: 14, alignSelf: 'center', padding: 8 },
});
