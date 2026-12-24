import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBar } from '../components/HeaderBar';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { useApp } from '../context/AppContext';
import { FX_RATES, TRANSPORT_META } from '../data/mockData';
import { THEME } from '../theme/theme';
import { Incoterms, TransportMode } from '../types/models';
import { RBAC } from '../utils/rbac';

export const CreateRFQScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, role, selectedSku, createRfq, fxRates } = useApp();
  const isZh = lang === 'zh';
  const [itemName, setItemName] = useState(isZh ? selectedSku.titleZh : selectedSku.titleRu);
  const [mode, setMode] = useState<TransportMode>(selectedSku.recommendedMode);
  const [incoterms, setIncoterms] = useState<Incoterms>('CIF');
  const [targetPrice, setTargetPrice] = useState('82300');

  if (!RBAC.canCreateRfq(role)) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <HeaderBar title={isZh ? '新建询价单 (UC-03)' : 'Новый запрос RFQ (UC-03)'} onBack={() => navigation.goBack()} />
        <AccessDeniedCard
          ucCode="UC-03"
          role={role}
          lang={lang}
          allowedZh="买方 (R1)"
          allowedRu="Покупатель (R1)"
        />
      </SafeAreaView>
    );
  }

  const numPrice = parseFloat(targetPrice) || 0;
  const approxRub = Math.round(numPrice * fxRates.cnyToRub).toLocaleString('ru-RU');
  const isBuyerPays = incoterms === 'EXW' || incoterms === 'FOB';

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '新建询价单 (RFQ)' : 'Новый запрос (RFQ)'} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.label}>{isZh ? '货物名称与目录模板 *' : 'Товар и шаблон каталога *'}</Text>
            <Pressable onPress={() => navigation.navigate('CatalogPicker')}>
              <Text style={styles.linkText}>{isZh ? '重选目录 →' : 'Каталог →'}</Text>
            </Pressable>
          </View>
          <TextInput style={styles.input} value={itemName} onChangeText={setItemName} />

          <Text style={styles.label}>{isZh ? '期望跨境运输方式 *' : 'Предпочитаемый вид транспорта *'}</Text>
          <View style={styles.modeGrid}>
            {(['truck', 'rail', 'sea', 'air'] as TransportMode[]).map((m) => {
              const tm = TRANSPORT_META[m];
              const act = mode === m;
              return (
                <Pressable key={m} style={[styles.modeBtn, act && styles.modeBtnActive]} onPress={() => setMode(m)}>
                  <Text style={[styles.modeTitle, act && { color: THEME.colors.primary }]}>
                    {tm.icon} {isZh ? tm.zh : tm.ru}
                  </Text>
                  <Text style={styles.modeSub}>{isZh ? tm.daysZh : tm.daysRu}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>{isZh ? '贸易术语 (Incoterms 2020)' : 'Условия поставки (Incoterms 2020)'}</Text>
          <View style={styles.termsRow}>
            {(['EXW', 'FOB', 'CIF', 'DAP', 'DDP'] as Incoterms[]).map((tm) => (
              <Pressable key={tm} style={[styles.termChip, incoterms === tm && styles.termChipActive]} onPress={() => setIncoterms(tm)}>
                <Text style={[styles.termText, incoterms === tm && { color: '#FFF' }]}>{tm}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.infoBox}>
            <Text style={styles.infoText}>
              {isBuyerPays
                ? isZh
                  ? `ℹ ${incoterms} 条款：干线运费由买方承担（需 ${TRANSPORT_META[mode].docCode} 运单）`
                  : `ℹ ${incoterms}: фрахт оплачивает покупатель (${TRANSPORT_META[mode].docCode})`
                : isZh
                ? `ℹ ${incoterms} 条款：卖方承担干线运费与保险（需 ${TRANSPORT_META[mode].docCode} 运单）`
                : `ℹ ${incoterms}: фрахт оплачивает поставщик (${TRANSPORT_META[mode].docCode})`}
            </Text>
          </View>

          <Text style={styles.label}>{isZh ? '目标采购总价 (CNY)' : 'Целевой бюджет (CNY)'}</Text>
          <TextInput style={styles.input} value={targetPrice} onChangeText={setTargetPrice} keyboardType="numeric" />
          <Pressable onPress={() => navigation.navigate('FXCenter')}>
            <Text style={styles.fxHint}>
              💱 {isZh ? `折合 ≈ ${approxRub} ₽（CBR 13.20 · 点击查看汇率走势）` : `≈ ${approxRub} ₽ (ЦБ РФ 13.20 · График →)`}
            </Text>
          </Pressable>
        </View>

        <View style={styles.transBanner}>
          <Text style={styles.transTitle}>🌐 {isZh ? '中俄双语自动互译已启用' : 'Автоперевод RU ↔ ZH активен'}</Text>
          <Text style={styles.transSub}>
            {isZh
              ? `RU: ${selectedSku.titleRu} · ${TRANSPORT_META[mode].ru} · ${incoterms}`
              : `ZH: ${selectedSku.titleZh} · ${TRANSPORT_META[mode].zh} · ${incoterms}`}
          </Text>
        </View>

        <Pressable
          style={styles.primaryBtn}
          onPress={async () => {
            await createRfq({
              title: itemName,
              category: selectedSku.code,
              qty: selectedSku.moq,
              incoterms,
              target_price: targetPrice,
              currency: 'CNY',
              transport_mode: mode,
            });
            navigation.navigate('CompareOffers');
          }}
        >
          <Text style={styles.primaryBtnText}>
            {isZh ? '发布询价并查看供应商报价 →' : 'Опубликовать RFQ и смотреть офферы →'}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 12, paddingBottom: 32 },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 14, padding: 14, gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 12, fontWeight: '700', color: THEME.colors.text, marginTop: 4 },
  linkText: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  input: { backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 10, paddingHorizontal: 12, minHeight: 42, fontSize: 13.5, color: THEME.colors.text },
  modeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  modeBtn: { width: '48%', backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 10, padding: 10, gap: 2 },
  modeBtnActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary, borderWidth: 1.5 },
  modeTitle: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.text },
  modeSub: { fontSize: 10.5, color: THEME.colors.textSecondary },
  termsRow: { flexDirection: 'row', gap: 6 },
  termChip: { flex: 1, paddingVertical: 8, borderRadius: 8, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, alignItems: 'center' },
  termChipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  termText: { fontSize: 12, fontWeight: '700', color: THEME.colors.textSecondary },
  infoBox: { backgroundColor: THEME.colors.railBg, borderRadius: 8, padding: 9 },
  infoText: { fontSize: 11, fontWeight: '600', color: THEME.colors.rail },
  fxHint: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  transBanner: { backgroundColor: THEME.colors.highlightBg, borderWidth: 1, borderColor: THEME.colors.highlightBorder, borderRadius: 12, padding: 12, gap: 3 },
  transTitle: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary },
  transSub: { fontSize: 11, color: THEME.colors.text },
  primaryBtn: { minHeight: 48, borderRadius: 13, backgroundColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
