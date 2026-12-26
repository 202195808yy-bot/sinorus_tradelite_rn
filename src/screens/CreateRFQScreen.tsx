import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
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

const CUSTOM_CATEGORIES = [
  { code: 'TEXTILE', zh: '纺织服装', ru: 'Текстиль' },
  { code: 'MACHINERY', zh: '机电设备', ru: 'Оборуд.' },
  { code: 'BUILDING', zh: '建材五金', ru: 'Стройматер.' },
  { code: 'CHEMICAL', zh: '化工原料', ru: 'Химия' },
  { code: 'CUSTOM', zh: '其他非标', ru: 'Другое' },
];

const CUSTOM_UNITS = [
  { code: 'шт.', zh: '件', ru: 'шт.' },
  { code: 'ед.', zh: '台/套', ru: 'ед.' },
  { code: 'кг', zh: 'kg', ru: 'кг' },
  { code: 'т', zh: '吨', ru: 'т' },
  { code: 'м', zh: '米', ru: 'м' },
  { code: 'кор.', zh: '箱', ru: 'кор.' },
];

export const CreateRFQScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const { lang, role, selectedSku, createRfq, fxRates } = useApp();
  const isZh = lang === 'zh';
  const routeCustom = Boolean(route?.params?.customMode);
  const routeInitialTitle = typeof route?.params?.initialTitle === 'string' ? route.params.initialTitle : '';
  const routeInitialCat = typeof route?.params?.initialCategory === 'string' ? route.params.initialCategory : 'CUSTOM';

  const [isCustom, setIsCustom] = useState<boolean>(routeCustom);
  const [itemName, setItemName] = useState(
    routeCustom ? routeInitialTitle : isZh ? selectedSku.titleZh : selectedSku.titleRu
  );
  const [customCategory, setCustomCategory] = useState<string>(
    CUSTOM_CATEGORIES.some((c) => c.code === routeInitialCat) ? routeInitialCat : 'CUSTOM'
  );
  const [customUnit, setCustomUnit] = useState<string>('шт.');
  const [customUnitText, setCustomUnitText] = useState<string>('');
  const [customHsCode, setCustomHsCode] = useState<string>('');
  const [customSpecs, setCustomSpecs] = useState<string>('');
  const [qty, setQty] = useState(routeCustom ? '100' : String(selectedSku.moq || 500));
  const [mode, setMode] = useState<TransportMode>(selectedSku.recommendedMode);
  const [incoterms, setIncoterms] = useState<Incoterms>('CIF');
  const [targetPrice, setTargetPrice] = useState(
    routeCustom ? '' : String(Math.round((selectedSku.refPriceCny || 24) * (selectedSku.moq || 500)))
  );

  useEffect(() => {
    if (route?.params?.customMode !== undefined) {
      const nextCustom = Boolean(route.params.customMode);
      setIsCustom(nextCustom);
      if (nextCustom) {
        if (typeof route.params.initialTitle === 'string') {
          setItemName(route.params.initialTitle);
        }
        if (typeof route.params.initialCategory === 'string') {
          const matched = CUSTOM_CATEGORIES.some((c) => c.code === route.params.initialCategory);
          setCustomCategory(matched ? route.params.initialCategory : 'CUSTOM');
        }
        setQty('100');
        setTargetPrice('');
      }
    }
  }, [route?.params?.customMode, route?.params?.initialTitle, route?.params?.initialCategory]);

  useEffect(() => {
    if (isCustom) return;
    setItemName(isZh ? selectedSku.titleZh : selectedSku.titleRu);
    setMode(selectedSku.recommendedMode);
    const nextQty = selectedSku.moq || 500;
    setQty(String(nextQty));
    setTargetPrice(String(Math.round((selectedSku.refPriceCny || 24) * nextQty)));
  }, [selectedSku.id, isZh, isCustom]);

  const switchMode = (nextCustom: boolean) => {
    setIsCustom(nextCustom);
    if (nextCustom) {
      if (itemName === selectedSku.titleZh || itemName === selectedSku.titleRu) {
        setItemName('');
      }
      setQty('100');
      setTargetPrice('');
    } else {
      setItemName(isZh ? selectedSku.titleZh : selectedSku.titleRu);
      setMode(selectedSku.recommendedMode);
      const nextQty = selectedSku.moq || 500;
      setQty(String(nextQty));
      setTargetPrice(String(Math.round((selectedSku.refPriceCny || 24) * nextQty)));
    }
  };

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
  const numQty = Math.max(1, parseInt(qty, 10) || (isCustom ? 1 : selectedSku.moq || 1));
  const approxRub = Math.round(numPrice * fxRates.cnyToRub).toLocaleString('ru-RU');
  const termInfo = INCOTERMS_META[incoterms];
  const isManualUnit = customUnit === '__CUSTOM__';
  const activeUnitObj = CUSTOM_UNITS.find((u) => u.code === customUnit) || CUSTOM_UNITS[0];
  const resolvedCustomUnit = isManualUnit ? (customUnitText.trim() || (isZh ? '自定义单位' : 'ед.')) : (isZh ? activeUnitObj.zh : activeUnitObj.ru);
  const activeUnitLabel = isCustom
    ? resolvedCustomUnit
    : isZh ? selectedSku.unitZh || 'kg' : selectedSku.unitRu || 'кг';
  const apiUnitCode = isCustom
    ? (isManualUnit ? customUnitText.trim().slice(0, 12) : activeUnitObj.code)
    : selectedSku.unitRu || 'шт.';

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '新建询价单 (RFQ)' : 'Новый запрос (RFQ)'} onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
      >
      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* Source Mode Switch: Catalog Template vs Custom Non-Standard */}
        <View style={styles.sourceSwitch}>
          <Pressable
            style={[styles.sourceTab, !isCustom && styles.sourceTabActive]}
            onPress={() => switchMode(false)}
          >
            <Text style={[styles.sourceTabText, !isCustom && styles.sourceTabTextActive]}>
              📦 {isZh ? '标准目录模板' : 'Из каталога'}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.sourceTab, isCustom && styles.sourceTabActive]}
            onPress={() => switchMode(true)}
          >
            <Text style={[styles.sourceTabText, isCustom && styles.sourceTabTextActive]}>
              ✏️ {isZh ? '自定义非标品' : 'Свой товар (OEM)'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.label}>
              {isCustom
                ? isZh ? '自定义采购品名 *' : 'Наименование товара *'
                : isZh ? '货物名称与目录模板 *' : 'Товар и шаблон каталога *'}
            </Text>
            <Pressable onPress={() => navigation.navigate('CatalogPicker')}>
              <Text style={styles.linkText}>
                {isCustom
                  ? isZh ? '去目录库找相似 →' : 'Открыть каталог →'
                  : isZh ? '重选目录 →' : 'Каталог →'}
              </Text>
            </Pressable>
          </View>
          <TextInput
            style={styles.input}
            value={itemName}
            onChangeText={setItemName}
            placeholder={
              isCustom
                ? isZh ? '例如：定制 304 不锈钢法兰 DN100 / OEM 针织面料' : 'Напр.: Фланец нерж. 304 DN100 (OEM)'
                : undefined
            }
            placeholderTextColor={THEME.colors.textSecondary}
          />

          {isCustom && (
            <>
              <Text style={styles.label}>{isZh ? '所属商品大类 *' : 'Категория товара *'}</Text>
              <View style={styles.chipWrap}>
                {CUSTOM_CATEGORIES.map((cat) => {
                  const act = customCategory === cat.code;
                  return (
                    <Pressable
                      key={cat.code}
                      style={[styles.smallChip, act && styles.smallChipActive]}
                      onPress={() => setCustomCategory(cat.code)}
                    >
                      <Text style={[styles.smallChipText, act && styles.smallChipTextActive]}>
                        {isZh ? cat.zh : cat.ru}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.label}>{isZh ? '计量单位 *' : 'Единица измерения *'}</Text>
              <View style={styles.chipWrap}>
                {CUSTOM_UNITS.map((u) => {
                  const act = customUnit === u.code;
                  return (
                    <Pressable
                      key={u.code}
                      style={[styles.smallChip, act && styles.smallChipActive]}
                      onPress={() => setCustomUnit(u.code)}
                    >
                      <Text style={[styles.smallChipText, act && styles.smallChipTextActive]}>
                        {isZh ? u.zh : u.ru}
                      </Text>
                    </Pressable>
                  );
                })}
                <Pressable
                  style={[styles.smallChip, isManualUnit && styles.smallChipActive]}
                  onPress={() => setCustomUnit('__CUSTOM__')}
                >
                  <Text style={[styles.smallChipText, isManualUnit && styles.smallChipTextActive]}>
                    {isZh ? '+ 自定义' : '+ Своя'}
                  </Text>
                </Pressable>
              </View>
              {isManualUnit && (
                <TextInput
                  style={styles.input}
                  value={customUnitText}
                  onChangeText={setCustomUnitText}
                  maxLength={12}
                  placeholder={isZh ? '输入自定义单位，如：卷 / ㎡ / 升 / 托盘 / рул.' : 'Напр.: рул. / м² / л / палл. (до 12 симв.)'}
                  placeholderTextColor={THEME.colors.textSecondary}
                />
              )}
            </>
          )}

          <View style={styles.twoCol}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>
                {isZh ? `采购数量 (${activeUnitLabel}) *` : `Кол-во (${activeUnitLabel}) *`}
              </Text>
              <TextInput
                style={styles.input}
                value={qty}
                onChangeText={(v) => {
                  setQty(v);
                  if (!isCustom) {
                    const parsed = parseInt(v, 10);
                    if (!Number.isNaN(parsed) && parsed > 0 && selectedSku.refPriceCny > 0) {
                      setTargetPrice(String(Math.round(parsed * selectedSku.refPriceCny)));
                    }
                  }
                }}
                keyboardType="numeric"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{isZh ? '目标采购总价 (CNY) *' : 'Бюджет (CNY) *'}</Text>
              <TextInput
                style={styles.input}
                value={targetPrice}
                onChangeText={setTargetPrice}
                keyboardType="numeric"
                placeholder={isCustom ? (isZh ? '如 50000' : 'напр. 50000') : undefined}
                placeholderTextColor={THEME.colors.textSecondary}
              />
            </View>
          </View>
          <Pressable onPress={() => navigation.navigate('FXCenter')}>
            <Text style={styles.fxHint}>
              💱 {isZh
                ? `折合 ≈ ${approxRub} ₽（${fxRates.source} ${fxRates.cnyToRub.toFixed(2)} · 点击查看汇率走势）`
                : `≈ ${approxRub} ₽ (${fxRates.source} ${fxRates.cnyToRub.toFixed(2)} · График →)`}
            </Text>
          </Pressable>

          {isCustom && (
            <>
              <Text style={styles.label}>
                {isZh ? 'HS / ТН ВЭД 编码（选填，供报关预审）' : 'Код ТН ВЭД (необяз., для таможни)'}
              </Text>
              <TextInput
                style={styles.input}
                value={customHsCode}
                onChangeText={setCustomHsCode}
                placeholder={isZh ? '例如：7307210000（不清楚可留空，由报关代理核定）' : 'Напр.: 7307210000 (можно оставить пустым)'}
                placeholderTextColor={THEME.colors.textSecondary}
                keyboardType="numeric"
              />

              <Text style={styles.label}>
                {isZh ? '规格 / 材质 / 包装要求（选填）' : 'Спецификация, материал и упаковка (необяз.)'}
              </Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={customSpecs}
                onChangeText={setCustomSpecs}
                multiline
                placeholder={
                  isZh
                    ? '填写尺寸、材质标准、出口木箱/托盘包装或俄文贴标要求，帮助供应商精准报价…'
                    : 'Укажите размеры, марку материала, упаковку или маркировку ЕАС для точного расчёта КП…'
                }
                placeholderTextColor={THEME.colors.textSecondary}
              />
            </>
          )}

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
            {isCustom
              ? isZh
                ? `提交后系统将自动翻译自定义品名与规格并推送给中俄供应商 · ${numQty} ${isManualUnit ? resolvedCustomUnit : activeUnitObj.ru} · ${TRANSPORT_META[mode].ru} · ${incoterms}`
                : `После отправки система переведёт описание для поставщиков · ${numQty} ${isManualUnit ? resolvedCustomUnit : activeUnitObj.zh} · ${TRANSPORT_META[mode].zh} · ${incoterms}`
              : isZh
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
            if (isCustom && isManualUnit && !customUnitText.trim()) {
              feedback.toast('warning', isZh ? '请填写自定义计量单位' : 'Укажите единицу измерения', isZh ? '例如：卷、㎡、升、托盘等' : 'Напр.: рул., м², л, палл.');
              return;
            }
            const titleParts = [itemName.trim()];
            if (isCustom && customHsCode.trim()) {
              titleParts.push(`[HS ${customHsCode.trim()}]`);
            }
            if (isCustom && customSpecs.trim()) {
              titleParts.push(`· ${customSpecs.trim()}`);
            }
            const composedTitle = titleParts.join(' ').slice(0, 200);
            const categoryCode = isCustom
              ? customCategory === 'CUSTOM'
                ? 'CUSTOM'
                : `CUSTOM-${customCategory}`
              : selectedSku.code;

            await createRfq({
              title: composedTitle,
              category: categoryCode,
              qty: numQty,
              unit: apiUnitCode,
              incoterms,
              target_price: String(numPrice),
              currency: 'CNY',
              transport_mode: mode,
            });
            feedback.toast(
              'success',
              isCustom
                ? isZh ? '自定义询价单已发布' : 'Нестандартный RFQ опубликован'
                : isZh ? '询价单已发布' : 'Запрос RFQ опубликован',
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
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 12, paddingBottom: 140 },
  sourceSwitch: {
    flexDirection: 'row',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  sourceTab: {
    flex: 1,
    minHeight: 38,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceTabActive: { backgroundColor: THEME.colors.primary },
  sourceTabText: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.textSecondary },
  sourceTabTextActive: { color: '#FFFFFF' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  smallChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  smallChipActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  smallChipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  smallChipTextActive: { color: THEME.colors.primary, fontWeight: '800' },
  textArea: { minHeight: 74, textAlignVertical: 'top', paddingVertical: 10 },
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
