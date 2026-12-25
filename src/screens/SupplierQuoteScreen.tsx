import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { TRANSPORT_META } from '../data/mockData';
import { localizeApiMessage } from '../i18n/translations';
import { tradeApi } from '../services/tradeApi';
import { THEME } from '../theme/theme';
import { Incoterms, TransportMode } from '../types/models';
import { RBAC } from '../utils/rbac';

interface LiveRfq {
  id: number;
  number: string;
  titleZh: string;
  titleRu: string;
  qty: number;
  unit: string;
  buyerZh: string;
  buyerRu: string;
  targetPrice: number;
  incoterms: Incoterms;
  deadline: string;
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

const INCOTERMS_LIST: Incoterms[] = ['EXW', 'FOB', 'CIF', 'DAP', 'DDP'];

export const SupplierQuoteScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, role, fxRates, apiOnline, addSyncOp } = useApp();
  const isZh = lang === 'zh';

  const fallbackRfq: LiveRfq = useMemo(
    () => ({
      id: 1,
      number: 'RFQ-2026-0418',
      titleZh: '二级棉纤维',
      titleRu: 'Хлопковое волокно, сорт 2',
      qty: 1500,
      unit: isZh ? '件' : 'шт.',
      buyerZh: '弗拉基米尔纺织 (RU)',
      buyerRu: 'ООО «ВладимирТекстиль»',
      targetPrice: 82300,
      incoterms: 'CIF',
      deadline: addDaysIso(7),
    }),
    [isZh]
  );

  const [rfqs, setRfqs] = useState<LiveRfq[]>([fallbackRfq]);
  const [selectedRfqIdx, setSelectedRfqIdx] = useState(0);
  const [price, setPrice] = useState('82300');
  const [moq, setMoq] = useState('500');
  const [leadDays, setLeadDays] = useState('14');
  const [incoterms, setIncoterms] = useState<Incoterms>('CIF');
  const [mode, setMode] = useState<TransportMode>('rail');
  const [validUntil, setValidUntil] = useState(addDaysIso(15));
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!apiOnline) return;
    let mounted = true;
    tradeApi
      .fetchRfqs()
      .then((raw) => {
        if (!mounted || !Array.isArray(raw) || raw.length === 0) return;
        const mapped: LiveRfq[] = raw
          .filter((r: any) => r.status === 'open' || r.status === 'quoted' || !r.status)
          .slice(0, 6)
          .map((r: any, idx: number) => {
            const orig = String(r.title || '').trim();
            const trans = String(r.title_translated || '').trim();
            const origZh = /[\u4e00-\u9fff]/.test(orig);
            const transZh = /[\u4e00-\u9fff]/.test(trans);
            const titleZh = origZh ? orig : transZh ? trans : orig || '采购询价需求';
            const titleRu = !origZh && orig ? orig : !transZh && trans ? trans : orig || 'Запрос КП';
            const rawDeadline = r.deadline ? String(r.deadline).slice(0, 10) : '';
            const todayIso = addDaysIso(0);
            const safeDeadline = rawDeadline && rawDeadline >= todayIso ? rawDeadline : addDaysIso(7 + idx * 2);
            return {
              id: Number(r.id || idx + 1),
              number: String(r.number || `RFQ-2026-0${idx + 1}`),
              titleZh,
              titleRu,
              qty: Number(r.qty || 1000),
              unit: String(r.unit || 'шт.'),
              buyerZh: r.company_name_cn || r.company_name_ru || '俄方采购商',
              buyerRu: r.company_name_ru || r.company_name_cn || 'Покупатель РФ',
              targetPrice: Number(r.target_price || 82300),
              incoterms: (r.incoterms as Incoterms) || 'CIF',
              deadline: safeDeadline,
            };
          });
        if (mapped.length > 0) {
          setRfqs(mapped);
          setPrice(String(Math.round(mapped[0].targetPrice || 82300)));
          setIncoterms(mapped[0].incoterms);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [apiOnline]);

  if (!RBAC.canSubmitOffer(role)) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <HeaderBar title={isZh ? '供应商提交报价' : 'Подача оффера'} onBack={() => navigation.goBack()} />
        <AccessDeniedCard
          ucCode="UC-02"
          role={role}
          lang={lang}
          allowedZh="供应商 (R2)"
          allowedRu="Поставщик (R2)"
        />
      </SafeAreaView>
    );
  }

  const activeRfq = rfqs[selectedRfqIdx] || rfqs[0];
  const numPrice = parseFloat(price) || 0;
  const approxRub = Math.round(numPrice * fxRates.cnyToRub).toLocaleString('en-US');

  const handleSubmit = async () => {
    if (numPrice <= 0) {
      feedback.toast('warning', isZh ? '请输入有效报价金额' : 'Введите корректную цену');
      return;
    }
    setSubmitting(true);
    try {
      if (apiOnline) {
        await tradeApi.submitOffer({
          request: activeRfq.id,
          price: String(numPrice),
          currency: 'CNY',
          moq: Number(moq) || 100,
          lead_days: Number(leadDays) || 14,
          incoterms,
          valid_until: validUntil,
        });
        feedback.toast(
          'success',
          isZh ? '报价已提交至买方' : 'Оффер отправлен покупателю',
          isZh ? `${activeRfq.number} · ¥ ${numPrice.toLocaleString('en-US')}（已自动译为俄语）` : `${activeRfq.number} · ¥ ${numPrice.toLocaleString('en-US')}`
        );
      } else {
        addSyncOp({
          id: `offer-${Date.now()}`,
          op: 'INSERT · offers',
          orderNo: activeRfq.number,
          time: isZh ? '刚刚' : 'Сейчас',
          status: 'pending',
          titleZh: `离线提交报价 ¥ ${numPrice.toLocaleString('en-US')}`,
          titleRu: `Офлайн-оффер ¥ ${numPrice.toLocaleString('en-US')}`,
        });
        feedback.toast('warning', isZh ? '报价已加入离线同步队列' : 'Оффер добавлен в офлайн-очередь');
      }
      navigation.goBack();
    } catch (err: any) {
      const msg = err?.response?.data?.detail || (isZh ? '提交报价失败，请核对参数后重试' : 'Ошибка отправки оффера');
      feedback.toast('error', isZh ? '提交未通过' : 'Ошибка', localizeApiMessage(String(msg), lang));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '供应商提交报价' : 'Подача коммерческого оффера'} onBack={() => navigation.goBack()} />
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
        {/* Selectable Live Open RFQs */}
        {rfqs.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {rfqs.map((r, idx) => {
              const act = idx === selectedRfqIdx;
              return (
                <Pressable
                  key={r.id}
                  style={[styles.rfqChip, act && styles.rfqChipActive]}
                  onPress={() => {
                    setSelectedRfqIdx(idx);
                    setPrice(String(Math.round(r.targetPrice || 82300)));
                    setIncoterms(r.incoterms);
                  }}
                >
                  <Text style={[styles.rfqChipText, act && { color: THEME.colors.primary, fontWeight: '800' }]}>
                    {r.number}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        <View style={styles.rfqBox}>
          <View style={styles.rowBetween}>
            <StatusPill label={isZh ? '俄方询价 · 已自动翻译' : 'Запрос РФ · Переведён'} variant="primary" />
            <Text style={styles.deadline}>
              {isZh ? `截止：${activeRfq.deadline}` : `До: ${activeRfq.deadline}`}
            </Text>
          </View>
          <Text style={styles.rfqTitle}>
            {activeRfq.number} · {isZh ? activeRfq.titleZh : activeRfq.titleRu} ({activeRfq.qty} {activeRfq.unit})
          </Text>
          <Text style={styles.rfqMeta}>
            {isZh
              ? `采购商：${activeRfq.buyerZh} · 目标价 ¥ ${activeRfq.targetPrice.toLocaleString('en-US')} · ${activeRfq.incoterms}`
              : `Покупатель: ${activeRfq.buyerRu} · Цель ¥ ${activeRfq.targetPrice.toLocaleString('en-US')} · ${activeRfq.incoterms}`}
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>{isZh ? '报价总额 (CNY) *' : 'Сумма оффера (CNY) *'}</Text>
          <TextInput style={styles.input} value={price} onChangeText={setPrice} keyboardType="numeric" />
          <Text style={styles.fxHint}>
            {isZh
              ? `买方将看到折算金额：≈ ${approxRub} ₽（${fxRates.source} ${fxRates.cnyToRub.toFixed(2)}）`
              : `Покупатель увидит: ≈ ${approxRub} ₽ (${fxRates.source} ${fxRates.cnyToRub.toFixed(2)})`}
          </Text>

          <View style={styles.rowTwo}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{isZh ? '最小起订量 (MOQ)' : 'Мин. партия (MOQ)'}</Text>
              <TextInput style={styles.input} value={moq} onChangeText={setMoq} keyboardType="numeric" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{isZh ? '承诺交期（天）' : 'Срок поставки (дн.)'}</Text>
              <TextInput style={styles.input} value={leadDays} onChangeText={setLeadDays} keyboardType="numeric" />
            </View>
          </View>

          <Text style={styles.label}>{isZh ? '贸易术语 (Incoterms)' : 'Условия Incoterms'}</Text>
          <View style={styles.modeGrid}>
            {INCOTERMS_LIST.map((inc) => {
              const act = incoterms === inc;
              return (
                <Pressable key={inc} style={[styles.modeChip, act && styles.modeChipActive]} onPress={() => setIncoterms(inc)}>
                  <Text style={[styles.modeText, act && { color: '#FFFFFF' }]}>{inc}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>{isZh ? '支持的跨境运输方式 *' : 'Вид доставки *'}</Text>
          <View style={styles.modeGrid}>
            {(['rail', 'truck', 'sea', 'air'] as TransportMode[]).map((m) => {
              const tm = TRANSPORT_META[m];
              const act = mode === m;
              return (
                <Pressable key={m} style={[styles.modeChip, act && styles.modeChipActive]} onPress={() => setMode(m)}>
                  <Text style={[styles.modeText, act && { color: '#FFFFFF' }]}>
                    {tm.icon} {isZh ? tm.zh : tm.ru}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>{isZh ? '报价有效期至' : 'Оффер действителен до'}</Text>
          <View style={styles.modeGrid}>
            {[
              { zh: '7 天', ru: '7 дн.', val: addDaysIso(7) },
              { zh: '15 天', ru: '15 дн.', val: addDaysIso(15) },
              { zh: '30 天', ru: '30 дн.', val: addDaysIso(30) },
            ].map((p) => {
              const act = validUntil === p.val;
              return (
                <Pressable key={p.zh} style={[styles.rfqChip, act && styles.rfqChipActive]} onPress={() => setValidUntil(p.val)}>
                  <Text style={[styles.rfqChipText, act && { color: THEME.colors.primary, fontWeight: '800' }]}>
                    {isZh ? p.zh : p.ru}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput style={styles.input} value={validUntil} onChangeText={setValidUntil} />

          <View style={styles.docHint}>
            <Text style={styles.docHintText}>
              ✓ {isZh ? `提交后将自动译为俄语并关联 ${TRANSPORT_META[mode].docCode} 出口单证模板` : `Автоперевод RU↔ZH + шаблон ${TRANSPORT_META[mode].docCode}`}
            </Text>
          </View>
        </View>

        <Pressable style={styles.primaryBtn} onPress={handleSubmit} disabled={submitting}>
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>
              {isZh ? `提交正式报价单 (¥ ${numPrice.toLocaleString('en-US')}) →` : `Отправить оффер (¥ ${numPrice.toLocaleString('en-US')}) →`}
            </Text>
          )}
        </Pressable>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 12, paddingBottom: 32 },
  chipRow: { gap: 8 },
  rfqChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  rfqChipActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  rfqChipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  rfqBox: { backgroundColor: THEME.colors.highlightBg, borderWidth: 1, borderColor: THEME.colors.highlightBorder, borderRadius: 13, padding: 13, gap: 5 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  deadline: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.error },
  rfqTitle: { fontSize: 14, fontWeight: '800', color: THEME.colors.text },
  rfqMeta: { fontSize: 12, color: THEME.colors.textSecondary },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 14, padding: 14, gap: 10 },
  label: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.text },
  input: { backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 10, paddingHorizontal: 12, minHeight: 42, fontSize: 14, color: THEME.colors.text },
  fxHint: { fontSize: 12, fontWeight: '600', color: THEME.colors.primary },
  rowTwo: { flexDirection: 'row', gap: 10 },
  modeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  modeChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 9, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border },
  modeChipActive: { backgroundColor: THEME.colors.success, borderColor: THEME.colors.success },
  modeText: { fontSize: 12, fontWeight: '700', color: THEME.colors.text },
  docHint: { backgroundColor: THEME.colors.successBg, borderRadius: 9, padding: 10 },
  docHintText: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.success },
  primaryBtn: { minHeight: 48, borderRadius: 13, backgroundColor: THEME.colors.success, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '700' },
});
