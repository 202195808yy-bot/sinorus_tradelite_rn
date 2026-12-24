import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBar } from '../components/HeaderBar';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { feedback } from '../components/FeedbackHost';
import { useApp } from '../context/AppContext';
import { TRANSPORT_META } from '../data/mockData';
import { THEME } from '../theme/theme';
import { Incoterms, TransportMode } from '../types/models';
import { RBAC } from '../utils/rbac';

const INCOTERMS_META: Record<
  Incoterms,
  { shortZh: string; shortRu: string; descZh: string; descRu: string }
> = {
  EXW: {
    shortZh: '工厂交货',
    shortRu: 'Самовывоз',
    descZh: '买方到中方工厂自提，承担全部跨境运费、出口/进口清关及运输风险',
    descRu: 'Покупатель забирает товар на заводе и несёт все расходы и риски',
  },
  FOB: {
    shortZh: '离岸价',
    shortRu: 'Порт отгр.',
    descZh: '卖方负责中方出口报关并装运至起运口岸/港口，干线运费与保险由买方承担',
    descRu: 'Поставщик оформляет экспорт и погрузку; фрахт и страховка на покупателе',
  },
  CIF: {
    shortZh: '到岸含险',
    shortRu: 'Фрахт+стр.',
    descZh: '卖方承担中方出口报关、干线运费及货运保险，买方负责俄方口岸进口清关',
    descRu: 'Поставщик оплачивает экспорт, фрахт и страховку; импорт на покупателе',
  },
  DAP: {
    shortZh: '目的地交货',
    shortRu: 'До пункта',
    descZh: '卖方全程运抵俄方指定仓库/口岸并承担途中风险，买方仅负责进口清关缴税',
    descRu: 'Поставщик доставляет до пункта в РФ; импортная растаможка на покупателе',
  },
  DDP: {
    shortZh: '双清包税',
    shortRu: 'Под ключ',
    descZh: '卖方包揽中俄双边报关、关税、干线运费与保险，直接完税交付至俄方收货仓',
    descRu: 'Поставка «под ключ»: поставщик оплачивает доставку, пошлины и таможню',
  },
};

export const CreateRFQScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, role, selectedSku, createRfq, fxRates } = useApp();
  const isZh = lang === 'zh';
  const [itemName, setItemName] = useState(isZh ? selectedSku.titleZh : selectedSku.titleRu);
  const [qty, setQty] = useState(String(selectedSku.moq || 500));
  const [mode, setMode] = useState<TransportMode>(selectedSku.recommendedMode);
  const [incoterms, setIncoterms] = useState<Incoterms>('CIF');
  const [targetPrice, setTargetPrice] = useState(
    String(Math.round((selectedSku.refPriceCny || 24) * (selectedSku.moq || 500)))
  );

  useEffect(() => {
    setItemName(isZh ? selectedSku.titleZh : selectedSku.titleRu);
    setMode(selectedSku.recommendedMode);
    const nextQty = selectedSku.moq || 500;
    setQty(String(nextQty));
    setTargetPrice(String(Math.round((selectedSku.refPriceCny || 24) * nextQty)));
  }, [selectedSku.id, isZh]);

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
  const numQty = Math.max(1, parseInt(qty, 10) || selectedSku.moq || 1);
  const approxRub = Math.round(numPrice * fxRates.cnyToRub).toLocaleString('ru-RU');
  const termInfo = INCOTERMS_META[incoterms];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '新建询价单 (RFQ)' : 'Новый запрос (RFQ)'} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.label}>{isZh ? '货物名称与目录模板 *' : 'Товар и шаблон каталога *'}</Text>
            <Pressable onPress={() => navigation.navigate('CatalogPicker')}>
              <Text style={styles.linkText}>{isZh ? '重选目录 →' : 'Каталог →'}</Text>
            </Pressable>
          </View>
          <TextInput style={styles.input} value={itemName} onChangeText={setItemName} />

          <View style={styles.twoCol}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{isZh ? `采购数量 (${selectedSku.unitZh || 'kg'}) *` : `Кол-во (${selectedSku.unitRu || 'кг'}) *`}</Text>
              <TextInput
                style={styles.input}
                value={qty}
                onChangeText={(v) => {
                  setQty(v);
                  const parsed = parseInt(v, 10);
                  if (!Number.isNaN(parsed) && parsed > 0 && selectedSku.refPriceCny > 0) {
                    setTargetPrice(String(Math.round(parsed * selectedSku.refPriceCny)));
                  }
                }}
                keyboardType="numeric"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{isZh ? '目标采购总价 (CNY) *' : 'Бюджет (CNY) *'}</Text>
              <TextInput style={styles.input} value={targetPrice} onChangeText={setTargetPrice} keyboardType="numeric" />
            </View>
          </View>
          <Pressable onPress={() => navigation.navigate('FXCenter')}>
            <Text style={styles.fxHint}>
              💱 {isZh
                ? `折合 ≈ ${approxRub} ₽（${fxRates.source} ${fxRates.cnyToRub.toFixed(2)} · 点击查看汇率走势）`
                : `≈ ${approxRub} ₽ (${fxRates.source} ${fxRates.cnyToRub.toFixed(2)} · График →)`}
            </Text>
          </Pressable>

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
            {(['EXW', 'FOB', 'CIF', 'DAP', 'DDP'] as Incoterms[]).map((tm) => {
              const active = incoterms === tm;
              return (
                <Pressable
                  key={tm}
                  style={[styles.termChip, active && styles.termChipActive]}
                  onPress={() => setIncoterms(tm)}
                >
                  <Text style={[styles.termCode, active && { color: '#FFF' }]}>{tm}</Text>
                  <Text style={[styles.termSub, active && { color: '#DBEAFE' }]} numberOfLines={1}>
                    {isZh ? INCOTERMS_META[tm].shortZh : INCOTERMS_META[tm].shortRu}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.infoBox}>
            <Text style={styles.infoTitle}>
              ℹ {incoterms} · {isZh ? termInfo.shortZh : termInfo.shortRu}（{isZh ? `需 ${TRANSPORT_META[mode].docLabelZh}` : TRANSPORT_META[mode].docLabelRu}）
            </Text>
            <Text style={styles.infoText}>{isZh ? termInfo.descZh : termInfo.descRu}</Text>
          </View>
        </View>

        <View style={styles.transBanner}>
          <Text style={styles.transTitle}>🌐 {isZh ? '中俄双语自动互译已启用' : 'Автоперевод RU ↔ ZH активен'}</Text>
          <Text style={styles.transSub}>
            {isZh
              ? `RU: ${selectedSku.titleRu} · ${numQty} ${selectedSku.unitRu || 'кг'} · ${TRANSPORT_META[mode].ru} · ${incoterms}`
              : `ZH: ${selectedSku.titleZh} · ${numQty} ${selectedSku.unitZh || 'kg'} · ${TRANSPORT_META[mode].zh} · ${incoterms}`}
          </Text>
        </View>

        <Pressable
          style={styles.primaryBtn}
          onPress={async () => {
            if (!itemName.trim() || numPrice <= 0) {
              feedback.toast('warning', isZh ? '请完善询价信息' : 'Заполните поля RFQ', isZh ? '请填写货物名称与有效目标总价' : 'Укажите товар и бюджет');
              return;
            }
            await createRfq({
              title: itemName.trim(),
              category: selectedSku.code,
              qty: numQty,
              incoterms,
              target_price: String(numPrice),
              currency: 'CNY',
              transport_mode: mode,
            });
            feedback.toast(
              'success',
              isZh ? '询价单已发布' : 'Запрос RFQ опубликован',
              isZh ? `${incoterms} · ${TRANSPORT_META[mode].zh} · 已推送至供应商` : `${incoterms} · ${TRANSPORT_META[mode].ru}`
            );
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
  twoCol: { flexDirection: 'row', gap: 10 },
  label: { fontSize: 12, fontWeight: '700', color: THEME.colors.text, marginTop: 4 },
  linkText: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  input: { backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 10, paddingHorizontal: 12, minHeight: 42, fontSize: 13.5, color: THEME.colors.text },
  modeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  modeBtn: { width: '48%', backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 10, padding: 10, gap: 2 },
  modeBtnActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary, borderWidth: 1.5 },
  modeTitle: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.text },
  modeSub: { fontSize: 10.5, color: THEME.colors.textSecondary },
  termsRow: { flexDirection: 'row', gap: 6 },
  termChip: { flex: 1, paddingVertical: 8, paddingHorizontal: 2, borderRadius: 9, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, alignItems: 'center', gap: 2 },
  termChipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  termCode: { fontSize: 12, fontWeight: '800', color: THEME.colors.text },
  termSub: { fontSize: 9.5, fontWeight: '600', color: THEME.colors.textSecondary },
  infoBox: { backgroundColor: THEME.colors.railBg, borderRadius: 9, padding: 10, gap: 3 },
  infoTitle: { fontSize: 11.5, fontWeight: '800', color: THEME.colors.rail },
  infoText: { fontSize: 11, fontWeight: '600', color: THEME.colors.rail, lineHeight: 16 },
  fxHint: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  transBanner: { backgroundColor: THEME.colors.highlightBg, borderWidth: 1, borderColor: THEME.colors.highlightBorder, borderRadius: 12, padding: 12, gap: 3 },
  transTitle: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary },
  transSub: { fontSize: 11, color: THEME.colors.text },
  primaryBtn: { minHeight: 48, borderRadius: 13, backgroundColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
