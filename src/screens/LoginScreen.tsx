import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, Alert, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { THEME } from '../theme/theme';

export const LoginScreen: React.FC = () => {
  const { lang, toggleLang, serverUrl, updateServerUrl, apiOnline, pingServer, loginWithApi, setIsLoggedIn } = useApp();
  const isZh = lang === 'zh';
  const [authTab, setAuthTab] = useState<'password' | 'otp'>('password');
  const [email, setEmail] = useState('buyer_ivan@tradelite.local');
  const [password, setPassword] = useState('TradeLite2026!');
  const [otpCode, setOtpCode] = useState('');
  const [urlInput, setUrlInput] = useState(serverUrl);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    setLoading(true);
    updateServerUrl(urlInput);
    const res = await loginWithApi(email.trim(), password);
    setLoading(false);
    if (res.mode === 'offline') {
      Alert.alert(
        isZh ? '已进入离线演示模式' : 'Офлайн / демо-режим',
        isZh
          ? `未检测到 ${urlInput} 上的 Django 后端，已自动切换本地数据模式。`
          : `Сервер ${urlInput} недоступен — включён автономный режим.`
      );
    }
  };

  const handlePing = async () => {
    updateServerUrl(urlInput);
    const ok = await pingServer();
    Alert.alert(
      ok ? (isZh ? '后端连接成功' : 'Сервер онлайн') : isZh ? '后端未连接' : 'Сервер недоступен',
      ok ? `${urlInput}/api/v1/health/ · 200 OK` : `${urlInput}/api/v1/health/`
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.wrap}>
        <View style={styles.topRow}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>🔒 TLS 1.3 · JWT · Django REST API</Text>
          </View>
          <Pressable style={styles.langPill} onPress={toggleLang}>
            <Text style={styles.langText}>{isZh ? 'RU' : '中文'}</Text>
          </Pressable>
        </View>

        <View style={styles.logo}>
          <Text style={styles.logoText}>{isZh ? '中·俄' : 'RU·CN'}</Text>
        </View>
        <Text style={styles.title}>SinoRus TradeLite</Text>
        <Text style={styles.sub}>{isZh ? '中俄跨境贸易轻量化协同平台 v2.2' : 'Платформа трансграничной торговли v2.2'}</Text>

        <View style={styles.card}>
          <View style={styles.tabs}>
            <Pressable style={[styles.tabBtn, authTab === 'password' && styles.tabBtnActive]} onPress={() => setAuthTab('password')}>
              <Text style={[styles.tabText, authTab === 'password' && styles.tabTextActive]}>
                {isZh ? '企业密码登录' : 'Пароль'}
              </Text>
            </Pressable>
            <Pressable style={[styles.tabBtn, authTab === 'otp' && styles.tabBtnActive]} onPress={() => setAuthTab('otp')}>
              <Text style={[styles.tabText, authTab === 'otp' && styles.tabTextActive]}>
                {isZh ? '验证码 (OTP)' : 'Код OTP'}
              </Text>
            </Pressable>
          </View>

          <Text style={styles.label}>{isZh ? '工作邮箱 / 企业账号' : 'Корпоративный логин'}</Text>
          <TextInput style={styles.input} value={email} onChangeText={setEmail} autoCapitalize="none" />

          {authTab === 'password' ? (
            <>
              <Text style={styles.label}>{isZh ? '登录密码' : 'Пароль'}</Text>
              <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry />
            </>
          ) : (
            <>
              <Text style={styles.label}>{isZh ? '6 位一次性验证码' : '6-значный код OTP'}</Text>
              <TextInput style={styles.input} value={otpCode} onChangeText={setOtpCode} keyboardType="numeric" placeholder="123456" />
            </>
          )}

          <Text style={styles.label}>{isZh ? 'Django 后端地址 (Stage 3)' : 'Адрес сервера Django API'}</Text>
          <View style={styles.serverRow}>
            <TextInput style={[styles.input, { flex: 1 }]} value={urlInput} onChangeText={setUrlInput} autoCapitalize="none" />
            <Pressable style={styles.pingBtn} onPress={handlePing}>
              <Text style={styles.pingText}>{apiOnline ? '● OK' : 'Ping'}</Text>
            </Pressable>
          </View>

          <Pressable style={styles.primaryBtn} onPress={handleLogin} disabled={loading}>
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryText}>{isZh ? 'JWT 登录系统 →' : 'Войти через JWT →'}</Text>
            )}
          </Pressable>

          <Pressable
            style={styles.bioBtn}
            onPress={() => {
              setIsLoggedIn(true);
            }}
          >
            <Text style={styles.bioText}>✓ {isZh ? '生物识别快速登录 (CH-02)' : 'Биометрический вход (CH-02)'}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: THEME.colors.background },
  wrap: { padding: 20, gap: 8, paddingBottom: 32 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  badge: { backgroundColor: THEME.colors.highlightBg, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  badgeText: { fontSize: 11, fontWeight: '700', color: THEME.colors.primary },
  langPill: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999 },
  langText: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  logo: { width: 58, height: 58, borderRadius: 16, backgroundColor: THEME.colors.primary, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  logoText: { color: '#FFF', fontWeight: '800', fontSize: 14 },
  title: { fontSize: 22, fontWeight: '800', textAlign: 'center', color: THEME.colors.text },
  sub: { fontSize: 12.5, textAlign: 'center', color: THEME.colors.textSecondary, marginBottom: 10 },
  card: { backgroundColor: THEME.colors.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: THEME.colors.border, gap: 9 },
  tabs: { flexDirection: 'row', backgroundColor: THEME.colors.background, borderRadius: 10, padding: 3 },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  tabBtnActive: { backgroundColor: THEME.colors.surface },
  tabText: { fontSize: 12.5, fontWeight: '600', color: THEME.colors.textSecondary },
  tabTextActive: { color: THEME.colors.primary, fontWeight: '800' },
  label: { fontSize: 12, fontWeight: '700', color: THEME.colors.text },
  input: { minHeight: 44, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 10, paddingHorizontal: 12, fontSize: 13.5, color: THEME.colors.text },
  serverRow: { flexDirection: 'row', gap: 8 },
  pingBtn: { minHeight: 44, paddingHorizontal: 14, borderRadius: 10, backgroundColor: THEME.colors.highlightBg, justifyContent: 'center' },
  pingText: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary },
  primaryBtn: { minHeight: 48, backgroundColor: THEME.colors.primary, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  primaryText: { color: '#FFF', fontSize: 14.5, fontWeight: '700' },
  bioBtn: { minHeight: 46, backgroundColor: THEME.colors.successBg, borderWidth: 1, borderColor: THEME.colors.success, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  bioText: { color: THEME.colors.success, fontSize: 13.5, fontWeight: '700' },
});
