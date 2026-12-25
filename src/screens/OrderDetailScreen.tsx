import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { MOCK_ORDERS, TRANSPORT_META } from '../data/mockData';
import { localizeApiMessage } from '../i18n/translations';
import { tradeApi } from '../services/tradeApi';
import { THEME } from '../theme/theme';
import { UserRole } from '../types/models';
import { RBAC } from '../utils/rbac';

interface StageDef {
  code: string;
  idx: number;
  zh: string;
  ru: string;
  ownerZh: string;
  ownerRu: string;
  allowedRoles: UserRole[];
  ctaZh: string;
  ctaRu: string;
  placeholderZh: string;
  placeholderRu: string;
  quickNotesZh: string[];
  quickNotesRu: string[];
  outcomeOptionsZh?: string[];
  outcomeOptionsRu?: string[];
  route?: string;
}

const STAGE_DEFS: StageDef[] = [
  {
    code: 'RFQ_CONFIRMED',
    idx: 1,
    zh: '1. 规格确认与电子签约',
    ru: '1. Спецификация и подписание',
    ownerZh: '采购 / 供应',
    ownerRu: 'Покупатель / Поставщик',
    allowedRoles: ['R1_BUYER', 'R2_SUPPLIER', 'R6_ADMIN'],
    ctaZh: '确认签约',
    ctaRu: 'Подписать',
    placeholderZh: '填写合同号、规格确认备注…',
    placeholderRu: 'Номер контракта и комментарий…',
    quickNotesZh: ['双方已确认规格与贸易条款', '电子签约生效，启动备货'],
    quickNotesRu: ['Спецификация и условия согласованы', 'Контракт подписан'],
    outcomeOptionsZh: ['✓ 规格与 Incoterms 核对无误', '✓ 63-ФЗ 电子签章已生效'],
    outcomeOptionsRu: ['✓ Спецификация и Incoterms сверены', '✓ ПЭП 63-ФЗ подписан'],
    route: 'ChatDetail',
  },
  {
    code: 'PRODUCTION',
    idx: 2,
    zh: '2. 工厂生产备货与 QC',
    ru: '2. Производство и контроль QC',
    ownerZh: 'R2 供应商',
    ownerRu: 'R2 Поставщик',
    allowedRoles: ['R2_SUPPLIER', 'R6_ADMIN'],
    ctaZh: '质检完工',
    ctaRu: 'QC готово',
    placeholderZh: '填写批次号、QC 质检结果及合格数量…',
    placeholderRu: 'Номер партии, результат QC и объём…',
    quickNotesZh: ['QC 抽检合格，全数备货完成', '工厂质检报告已归档，待打包'],
    quickNotesRu: ['Контроль QC пройден', 'Партия готова к упаковке'],
    outcomeOptionsZh: ['✓ 全检合格', '✓ AQL 抽检合格', '⚠ 让步放行（附说明）'],
    outcomeOptionsRu: ['✓ 100% QC пройден', '✓ Выборочный AQL пройден', '⚠ Условный выпуск'],
    route: 'Documents',
  },
  {
    code: 'PACKAGING',
    idx: 3,
    zh: '3. 打包贴标与箱码绑定',
    ru: '3. Упаковка и маркировка',
    ownerZh: 'R2 供应商',
    ownerRu: 'R2 Поставщик',
    allowedRoles: ['R2_SUPPLIER', 'R6_ADMIN'],
    ctaZh: '打包登记',
    ctaRu: 'Упаковано',
    placeholderZh: '填写总件数/箱数、箱码/封条号及俄文唛头贴标情况…',
    placeholderRu: 'Кол-во мест/коробок, штрихкоды и маркировка ЕАС…',
    quickNotesZh: ['已完成扫码绑定箱码与俄文唛头贴标', '出口木箱/托盘加固完成，件数核对无误'],
    quickNotesRu: ['Штрихкоды привязаны, маркировка ЕАС нанесена', 'Паллетирование завершено'],
    route: 'Scanner',
  },
  {
    code: 'DISPATCHED',
    idx: 4,
    zh: '4. 批次发运与运输配置',
    ru: '4. Отгрузка и транспорт',
    ownerZh: 'R2 供应 / R3 物流',
    ownerRu: 'R2 / R3',
    allowedRoles: ['R2_SUPPLIER', 'R3_LOGISTICS', 'R6_ADMIN'],
    ctaZh: '发运确认',
    ctaRu: 'Отгружено',
    placeholderZh: '填写车牌/柜号、运单号及启运时间…',
    placeholderRu: 'Номер контейнера/авто и накладной…',
    quickNotesZh: ['全部批次已装车/装柜启运', '干线运单已录入并同步追踪'],
    quickNotesRu: ['Все партии отгружены', 'Накладная внесена в систему'],
    route: 'ShipmentDispatch',
  },
  {
    code: 'CUSTOMS',
    idx: 5,
    zh: '5. 边境口岸报关清关',
    ru: '5. Таможня (КПП)',
    ownerZh: 'R4 报关代理',
    ownerRu: 'R4 Брокер',
    allowedRoles: ['R4_CUSTOMS', 'R6_ADMIN'],
    ctaZh: '放行确认',
    ctaRu: 'Выпущено',
    placeholderZh: '填写报关单号、口岸名称及查验放行说明…',
    placeholderRu: 'Номер ДТ, название КПП и отметка о выпуске…',
    quickNotesZh: ['单证齐套审核通过，口岸已放行', '关税缴纳完毕，海关放行转俄境派送'],
    quickNotesRu: ['Документы проверены, выпуск разрешён', 'Пошлины уплачены, груз выпущен'],
    route: 'Documents',
  },
  {
    code: 'DELIVERED',
    idx: 6,
    zh: '6. 目的仓验货与签收',
    ru: '6. Приёмка на складе в РФ',
    ownerZh: 'R3 物流 / R1 买方',
    ownerRu: 'R3 / R1',
    allowedRoles: ['R3_LOGISTICS', 'R1_BUYER', 'R6_ADMIN'],
    ctaZh: '确认签收',
    ctaRu: 'Принято',
    placeholderZh: '填写签收人、实收件数及外包装验收情况…',
    placeholderRu: 'Приёмщик, фактическое кол-во и состояние груза…',
    quickNotesZh: ['目的仓清点件数一致，外包装完好签收', '已入弗拉基米尔保税仓，无货损'],
    quickNotesRu: ['Груз принят без повреждений', 'Количество сверено, принято на склад'],
    outcomeOptionsZh: ['✓ 件数与外包装完好签收', '⚠ 轻微破损已现场留证'],
    outcomeOptionsRu: ['✓ Принято без повреждений', '⚠ Есть замечания (зафиксировано)'],
    route: 'Tracking',
  },
  {
    code: 'SETTLED',
    idx: 7,
    zh: '7. 财务尾款核销与归档',
    ru: '7. Расчёт и архив',
    ownerZh: 'R5 财务专员',
    ownerRu: 'R5 Финансы',
    allowedRoles: ['R5_FINANCE', 'R6_ADMIN'],
    ctaZh: '核销归档',
    ctaRu: 'Закрыть',
    placeholderZh: '填写 CIPS/SWIFT 银行回单号及尾款核销备注…',
    placeholderRu: 'Номер платёжного поручения CIPS/SWIFT и комментарий…',
    quickNotesZh: ['尾款 CIPS 到账核销完毕，订单归档', '货款与运费全部结清，税务单证已存档'],
    quickNotesRu: ['Оплата подтверждена, заказ закрыт в архив', 'Взаиморасчёты полностью завершены'],
    route: 'Payments',
  },
];

export const OrderDetailScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const { lang, role, orders, shipments, documents, payments, incidents, apiOnline, isSyncing, refreshLiveData } = useApp();
  const isZh = lang === 'zh';
  const orderNo = route?.params?.orderNo || orders[0]?.number || MOCK_ORDERS[0].number;
  const order = orders.find((o) => o.number === orderNo) || orders[0] || MOCK_ORDERS[0];
  const tm = TRANSPORT_META[order.mode];

  const [tab, setTab] = useState<'stages' | 'shipments'>('stages');
  const [completedOverrides, setCompletedOverrides] = useState<string[]>([]);
  const [busyStage, setBusyStage] = useState<string | null>(null);
  const [confirmStage, setConfirmStage] = useState<StageDef | null>(null);
  const [stageOutcome, setStageOutcome] = useState('');
  const [stageNote, setStageNote] = useState('');

  const orderShipments = useMemo(
    () => shipments.filter((s) => s.orderNo === order.number),
    [shipments, order.number]
  );
  const orderDocs = useMemo(
    () => documents.filter((d) => d.orderNo === order.number),
    [documents, order.number]
  );
  const orderPayments = useMemo(
    () => payments.filter((p) => p.orderNo === order.number),
    [payments, order.number]
  );
  const orderDocsCount = orderDocs.length;
  const orderIncCount = incidents.filter((i) => i.orderNo === order.number && i.status !== 'resolved').length;

  const canCommercial = RBAC.canViewCommercial(role);

  const getStageGate = (st: StageDef): {
    blocked: boolean;
    warning?: boolean;
    titleZh: string;
    titleRu: string;
    descZh: string;
    descRu: string;
    actionRoute?: string;
    actionZh?: string;
    actionRu?: string;
    secondaryRoute?: string;
    secondaryZh?: string;
    secondaryRu?: string;
  } => {
    if (st.code === 'RFQ_CONFIRMED') {
      const commercialPart = canCommercial ? ` · ¥ ${order.amountCny.toLocaleString('en-US')}` : '';
      return {
        blocked: false,
        titleZh: `签约核对：${order.incoterms} · ${tm.zh}${commercialPart}`,
        titleRu: `Сверка контракта: ${order.incoterms} · ${tm.ru}${commercialPart}`,
        descZh: '请确认双方已就商品规格、贸易术语及 63-ФЗ 电子签章达成一致；若有异议可先双语沟通。',
        descRu: 'Убедитесь, что спецификация, Incoterms и ПЭП 63-ФЗ согласованы сторонами.',
        actionRoute: RBAC.canUseChat(role) ? 'ChatDetail' : undefined,
        actionZh: '💬 去双语会话核对规格 →',
        actionRu: '💬 Уточнить в чате →',
      };
    }
    if (st.code === 'PRODUCTION') {
      return {
        blocked: false,
        titleZh: '出厂质量闸口：请选择 QC 质检结论',
        titleRu: 'Контроль качества: выберите итог QC',
        descZh: '建议同步在单证中心上传工厂出厂质检报告/合格证，结论将写入审计日志（AuditLog）。',
        descRu: 'Рекомендуется прикрепить акт QC в разделе «Документы». Итог попадёт в аудит.',
        actionRoute: RBAC.canAccessDocuments(role) ? 'Documents' : undefined,
        actionZh: '📄 去单证中心上传质检报告 →',
        actionRu: '📄 Загрузить акт QC →',
      };
    }
    if (st.code === 'DISPATCHED') {
      if (orderShipments.length === 0) {
        return {
          blocked: true,
          warning: true,
          titleZh: '前置条件未满足：尚未录入发运批次',
          titleRu: 'Не выполнено: нет партий отгрузки',
          descZh: '需先在「批次发运」录入至少 1 条运单/车柜信息，才能确认发运完成。',
          descRu: 'Сначала добавьте хотя бы одну партию отгрузки в разделе «Отгрузка».',
          actionRoute: RBAC.canDispatchShipment(role) ? 'ShipmentDispatch' : undefined,
          actionZh: '去录入发运批次 →',
          actionRu: 'Добавить партию →',
        };
      }
      return {
        blocked: false,
        titleZh: `前置检查通过：已录入 ${orderShipments.length} 个发运批次`,
        titleRu: `Проверка пройдена: партий отгрузки — ${orderShipments.length}`,
        descZh: '确认所有批次均已启运后，填写交接备注即可推进至口岸报关。',
        descRu: 'Подтвердите отправку всех партий для перехода к таможне.',
      };
    }
    if (st.code === 'CUSTOMS') {
      const unverifiedReq = orderDocs.filter((d) => d.required && d.status !== 'verified');
      if (orderDocs.length === 0 || unverifiedReq.length > 0) {
        return {
          blocked: true,
          warning: true,
          titleZh:
            orderDocs.length === 0
              ? '前置条件未满足：尚未上传清关单证'
              : `前置条件未满足：还有 ${unverifiedReq.length} 份必传单证未核验`,
          titleRu:
            orderDocs.length === 0
              ? 'Не выполнено: не загружены документы'
              : `Не выполнено: не проверено обязательных док. — ${unverifiedReq.length}`,
          descZh: '根据海关放行门禁，所有必传单证需先在「单证中心」核验通过。',
          descRu: 'Все обязательные документы должны иметь статус «Проверено».',
          actionRoute: RBAC.canAccessDocuments(role) ? 'Documents' : undefined,
          actionZh: '去核验清关单证 →',
          actionRu: 'Проверить документы →',
        };
      }
      return {
        blocked: false,
        titleZh: `前置检查通过：${orderDocs.length} 份单证已齐套核验`,
        titleRu: `Проверка пройдена: документы (${orderDocs.length}) проверены`,
        descZh: '填写报关单号或口岸放行说明后，即可标记清关放行。',
        descRu: 'Укажите номер ДТ и подтвердите таможенный выпуск.',
      };
    }
    if (st.code === 'DELIVERED') {
      if (orderIncCount > 0) {
        return {
          blocked: false,
          warning: true,
          titleZh: `风险预警：当前存在 ${orderIncCount} 条未处理异常`,
          titleRu: `Внимание: открытых инцидентов — ${orderIncCount}`,
          descZh: '该订单仍有未解决的货损/短装/查验异常，建议先核实异常再签收；若带保留意见签收请选择下方验收结论。',
          descRu: 'По заказу есть нерешённые инциденты. Проверьте их перед подписанием приёмки.',
          actionRoute: role !== 'R5_FINANCE' ? 'Incidents' : undefined,
          actionZh: `⚠ 去核实未结异常 (${orderIncCount}) →`,
          actionRu: `⚠ Проверить инциденты (${orderIncCount}) →`,
          secondaryRoute: RBAC.canTrackLogistics(role) ? 'Tracking' : undefined,
          secondaryZh: '📍 查看物流轨迹 →',
          secondaryRu: '📍 Трекинг →',
        };
      }
      return {
        blocked: false,
        titleZh: '前置检查通过：当前无未结异常，可验货签收',
        titleRu: 'Проверка пройдена: открытых инцидентов нет',
        descZh: '请核对目的仓实收件数与外包装完好情况，选择验收结论并记录签收人。',
        descRu: 'Сверьте фактическое количество мест и состояние упаковки перед приёмкой.',
        actionRoute: RBAC.canTrackLogistics(role) ? 'Tracking' : undefined,
        actionZh: '📍 查看多式联运轨迹 →',
        actionRu: '📍 Проверить трекинг →',
      };
    }
    if (st.code === 'SETTLED') {
      const hasConfirmedPay = orderPayments.some((p) => p.status === 'confirmed');
      if (!hasConfirmedPay) {
        return {
          blocked: true,
          warning: true,
          titleZh: '前置条件未满足：财务尚未确认到账',
          titleRu: 'Не выполнено: оплата не подтверждена',
          descZh: '需先由财务在「财务结算」核销确认银行水单到账，才可归档订单。',
          descRu: 'Сначала подтвердите поступление средств в разделе «Финансы».',
          actionRoute: RBAC.canAccessPayments(role) ? 'Payments' : undefined,
          actionZh: '去财务结算核销 →',
          actionRu: 'Перейти в Финансы →',
        };
      }
      return {
        blocked: false,
        titleZh: '前置检查通过：财务已核销确认收款',
        titleRu: 'Проверка пройдена: оплата подтверждена',
        descZh: '确认尾款与单据均已归档后，可正式完结本笔订单。',
        descRu: 'После подтверждения заказ будет переведён в архив.',
      };
    }
    if (st.code === 'PACKAGING') {
      return {
        blocked: false,
        titleZh: '建议先完成扫码绑箱码与俄文唛头核对',
        titleRu: 'Рекомендуется привязать штрихкоды коробок',
        descZh: '填写装箱件数与贴标说明，提交后将写入订单审计日志（AuditLog）。',
        descRu: 'Укажите число мест и маркировку — запись сохранится в журнале аудита.',
        actionRoute: RBAC.canScanBarcode(role) ? 'Scanner' : undefined,
        actionZh: '⊞ 先去扫码绑定箱码 →',
        actionRu: '⊞ Сканировать штрихкод →',
      };
    }
    return {
      blocked: false,
      titleZh: '完工留痕确认（防误操作）',
      titleRu: 'Подтверждение завершения этапа',
      descZh: '推进后不可撤回，请填写简明交接/完工备注，系统将自动记录操作人与时间。',
      descRu: 'Действие необратимо. Укажите комментарий для журнала аудита.',
    };
  };

  const tabs: { key: string; zh: string; ru: string; route?: string; show: boolean }[] = [
    { key: 'stages', zh: `履约阶段 ${order.stageCurrent}/${order.stageTotal}`, ru: `Этапы ${order.stageCurrent}/${order.stageTotal}`, show: true },
    { key: 'shipments', zh: `批次 (${orderShipments.length})`, ru: `Партии (${orderShipments.length})`, show: true },
    { key: 'docs', zh: `单证 (${orderDocsCount})`, ru: `Док. (${orderDocsCount})`, route: 'Documents', show: RBAC.canAccessDocuments(role) },
    { key: 'incidents', zh: `异常 (${orderIncCount})`, ru: `Риски (${orderIncCount})`, route: 'Incidents', show: role !== 'R5_FINANCE' },
    { key: 'chat', zh: '双语消息', ru: 'Чат', route: 'ChatDetail', show: RBAC.canUseChat(role) },
  ].filter((t) => t.show);

  const handleQuickAction = (routeName: string) => {
    const cur = order.stageCurrent;
    if (routeName === 'Scanner' && cur < 3) {
      feedback.toast(
        'warning',
        isZh ? '工厂尚未进入打包环节' : 'Упаковка ещё не началась',
        isZh
          ? `当前为第 ${cur}/7 阶段，请等待 R2 完成生产备货后再扫码绑箱`
          : `Текущий этап ${cur}/7. Дождитесь завершения производства (R2).`
      );
      return;
    }
    if (routeName === 'ShipmentDispatch' && cur < 4) {
      feedback.toast(
        'warning',
        isZh ? '暂不可提前登记发运' : 'Отгрузка пока недоступна',
        isZh
          ? `当前为第 ${cur}/7 阶段，请等待工厂完成生产与打包贴标后再发运`
          : `Текущий этап ${cur}/7. Сначала завершите производство и упаковку.`
      );
      return;
    }
    if (routeName === 'Tracking' && cur < 4 && orderShipments.length === 0) {
      feedback.toast(
        'info',
        isZh ? '该订单尚未发运' : 'Заказ ещё не отгружен',
        isZh ? '完成阶段 4 批次发运后即可在此查看实时轨迹' : 'Трекинг появится после этапа 4 (Отгрузка).'
      );
      return;
    }
    navigation.navigate(routeName, { orderNo: order.number });
  };

  const quickActions = [
    { labelZh: '⊞ 扫码', labelRu: '⊞ Сканер', route: 'Scanner', show: RBAC.canScanBarcode(role), danger: false, locked: order.stageCurrent < 3 },
    { labelZh: '🚛 发运', labelRu: '🚛 Отгрузка', route: 'ShipmentDispatch', show: RBAC.canDispatchShipment(role), danger: false, locked: order.stageCurrent < 4 },
    { labelZh: '📍 跟踪', labelRu: '📍 Трекинг', route: 'Tracking', show: RBAC.canTrackLogistics(role), danger: false, locked: order.stageCurrent < 4 && orderShipments.length === 0 },
    { labelZh: '💳 结算', labelRu: '💳 Оплаты', route: 'Payments', show: RBAC.canAccessPayments(role), danger: false, locked: false },
    { labelZh: '⚠ 异常', labelRu: '⚠ Риск', route: 'Incidents', show: role !== 'R5_FINANCE', danger: true, locked: false },
  ].filter((q) => q.show);

  const handleCompleteStage = async (st: StageDef, noteText: string) => {
    setBusyStage(st.code);
    try {
      const numId = Number(order.id);
      const todayIso = new Date().toISOString().slice(0, 10);
      if (apiOnline && !Number.isNaN(numId)) {
        await tradeApi.completeOrderStage(numId, {
          stage_code: st.code,
          actual_date: todayIso,
          note: noteText.trim(),
        });
        await refreshLiveData();
      }
      setCompletedOverrides((prev) => (prev.includes(st.code) ? prev : [...prev, st.code]));
      setConfirmStage(null);
      setStageNote('');
      feedback.toast(
        'success',
        isZh ? '阶段已确认完工并写入审计日志' : 'Этап завершён и записан в аудит',
        noteText.trim() || (isZh ? st.zh : st.ru)
      );
    } catch (err: any) {
      const httpStatus = err?.response?.status;
      const rawDetail = String(err?.response?.data?.detail || '');
      if (httpStatus === 409 || /already completed/i.test(rawDetail)) {
        setCompletedOverrides((prev) => (prev.includes(st.code) ? prev : [...prev, st.code]));
        setConfirmStage(null);
        await refreshLiveData();
        feedback.toast(
          'info',
          isZh ? '该阶段已完成' : 'Этап уже завершён',
          isZh ? '后端已自动完成该阶段归档，已同步最新状态' : 'Статус этапа обновлён с сервера'
        );
        return;
      }
      const msg = rawDetail || (isZh ? '当前角色无权推进此阶段或前置条件未满足' : 'Нет прав или не выполнены условия этапа');
      feedback.toast('error', isZh ? '无法推进阶段' : 'Ограничение этапа', localizeApiMessage(msg, lang));
    } finally {
      setBusyStage(null);
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={`${isZh ? '订单' : 'Заказ'} ${order.number}`} onBack={() => navigation.goBack()} />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabBar} contentContainerStyle={styles.tabBarInner}>
        {tabs.map((tb) => {
          const act = tab === tb.key;
          return (
            <Pressable
              key={tb.key}
              style={[styles.tabItem, act && styles.tabItemActive]}
              onPress={() => {
                if (tb.route) {
                  navigation.navigate(tb.route, { orderNo: order.number });
                } else {
                  setTab(tb.key as 'stages' | 'shipments');
                }
              }}
            >
              <Text style={[styles.tabText, act && styles.tabTextActive]}>{isZh ? tb.zh : tb.ru}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={<RefreshControl refreshing={isSyncing} onRefresh={refreshLiveData} />}
      >
        {/* Unified Order Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.summaryTitle}>{isZh ? order.titleZh : order.titleRu}</Text>
            <StatusPill label={`${tm.icon} ${isZh ? tm.zh : tm.ru}`} variant="rail" />
          </View>
          <Text style={styles.summaryMeta}>
            {isZh
              ? `${order.supplierZh}${canCommercial ? ` · ¥ ${order.amountCny.toLocaleString('en-US')}` : ''} · ${order.incoterms} · 电子签约已生效`
              : `${order.supplierRu}${canCommercial ? ` · ¥ ${order.amountCny.toLocaleString('en-US')}` : ''} · ${order.incoterms} · ПЭП 63-ФЗ`}
          </Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.round(order.progress * 100)}%` }]} />
          </View>
        </View>

        {/* Role-Scoped Quick Actions */}
        {quickActions.length > 0 && (
          <View style={styles.quickRow}>
            {quickActions.map((q) => (
              <Pressable
                key={q.route}
                style={[
                  styles.quickBtn,
                  q.danger && { borderColor: '#FECACA' },
                  q.locked && { opacity: 0.5 },
                ]}
                onPress={() => handleQuickAction(q.route)}
              >
                <Text style={[styles.quickText, q.danger && { color: THEME.colors.error }]}>
                  {isZh ? q.labelZh : q.labelRu}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        {tab === 'stages' &&
          STAGE_DEFS.map((st) => {
            const allStagesCompleted = order.progress >= 1;
            const isDone = allStagesCompleted || st.idx < order.stageCurrent || completedOverrides.includes(st.code);
            const isCur = !isDone && st.idx === order.stageCurrent;
            const isBusy = busyStage === st.code;
            const canActThisStage = st.allowedRoles.includes(role);
            const canJumpRoute =
              st.route &&
              ((st.route === 'ChatDetail' && RBAC.canUseChat(role)) ||
                (st.route === 'Scanner' && RBAC.canScanBarcode(role)) ||
                (st.route === 'ShipmentDispatch' && RBAC.canDispatchShipment(role)) ||
                (st.route === 'Documents' && RBAC.canAccessDocuments(role)) ||
                (st.route === 'Tracking' && RBAC.canTrackLogistics(role)) ||
                (st.route === 'Payments' && RBAC.canAccessPayments(role)));

            return (
              <View key={st.code} style={[styles.stageCard, isCur && styles.stageCurrent]}>
                <View style={[styles.dot, isDone ? styles.dotDone : isCur ? styles.dotCur : styles.dotIdle]}>
                  <Text
                    style={{
                      color: isDone ? THEME.colors.success : isCur ? THEME.colors.primary : THEME.colors.textSecondary,
                      fontWeight: '800',
                    }}
                  >
                    {isDone ? '✓' : isCur ? '●' : '○'}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.stageTitle}>{isZh ? st.zh : st.ru}</Text>
                  <Text style={styles.stageSub}>
                    {isZh ? `责任方：${st.ownerZh}` : `Ответственный: ${st.ownerRu}`}
                  </Text>
                </View>
                {isBusy ? (
                  <ActivityIndicator size="small" color={THEME.colors.primary} />
                ) : isCur && canActThisStage ? (
                  <Pressable
                    style={[styles.stageCta, { backgroundColor: THEME.colors.primary }]}
                    onPress={() => {
                      const opts = isZh ? st.outcomeOptionsZh : st.outcomeOptionsRu;
                      setStageOutcome(opts?.[0] || '');
                      setStageNote('');
                      setConfirmStage(st);
                    }}
                  >
                    <Text style={[styles.stageCtaText, { color: '#FFFFFF' }]}>
                      {isZh ? st.ctaZh : st.ctaRu}
                    </Text>
                  </Pressable>
                ) : isCur && !canActThisStage ? (
                  <View style={styles.waitingBadge}>
                    <Text style={styles.waitingBadgeText}>
                      {isZh ? '待责任方' : 'Ожидание'}
                    </Text>
                  </View>
                ) : isDone && canJumpRoute ? (
                  <Pressable style={styles.stageCta} onPress={() => navigation.navigate(st.route, { orderNo: order.number })}>
                    <Text style={styles.stageCtaText}>{isZh ? '查看 →' : 'Открыть →'}</Text>
                  </Pressable>
                ) : isDone ? (
                  <Text style={styles.doneLabel}>{isZh ? '已完成' : 'Готово'}</Text>
                ) : st.code === 'CUSTOMS' && canJumpRoute ? (
                  <Pressable style={styles.prepCta} onPress={() => navigation.navigate(st.route, { orderNo: order.number })}>
                    <Text style={styles.prepCtaText}>{isZh ? '预备单证' : 'Подг. док.'}</Text>
                  </Pressable>
                ) : (
                  <View style={styles.lockedBadge}>
                    <Text style={styles.lockedBadgeText}>{isZh ? '未开始' : 'Не начат'}</Text>
                  </View>
                )}
              </View>
            );
          })}

        {tab === 'shipments' && (
          <>
            {orderShipments.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.stageSub}>
                  {isZh ? '当前订单暂无发运批次记录' : 'По этому заказу пока нет партий отгрузки'}
                </Text>
              </View>
            ) : (
              orderShipments.map((shp) => {
                const sm = TRANSPORT_META[shp.mode];
                return (
                  <Pressable
                    key={shp.id}
                    style={styles.card}
                    onPress={() => RBAC.canTrackLogistics(role) && navigation.navigate('Tracking')}
                  >
                    <View style={styles.rowBetween}>
                      <StatusPill
                        label={isZh ? `第 ${shp.batchIndex} 批（共 ${shp.totalBatches} 批）` : `Партия ${shp.batchIndex} из ${shp.totalBatches}`}
                        variant="primary"
                      />
                      <StatusPill label={`${sm.icon} ${isZh ? sm.zh : sm.ru}`} variant="rail" />
                    </View>
                    <Text style={styles.stageTitle}>{shp.number} · {shp.vehicleOrContainer}</Text>
                    <Text style={styles.stageSub}>
                      {isZh
                        ? `单证：${shp.docRef}${canCommercial ? ` · 运费 ¥ ${shp.freightCny}` : ''}`
                        : `Док.: ${shp.docRef}${canCommercial ? ` · Фрахт ¥ ${shp.freightCny}` : ''}`}
                    </Text>
                  </Pressable>
                );
              })
            )}
            {RBAC.canDispatchShipment(role) && (
              <Pressable style={styles.primaryBtn} onPress={() => navigation.navigate('ShipmentDispatch')}>
                <Text style={styles.primaryBtnText}>{isZh ? '+ 录入新批次发运 →' : '+ Оформить новую партию →'}</Text>
              </Pressable>
            )}
          </>
        )}
      </ScrollView>

      {/* Stage Completion Confirmation & Gate Modal */}
      <Modal
        visible={Boolean(confirmStage)}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmStage(null)}
      >
        <View style={styles.modalBackdrop}>
          {confirmStage && (() => {
            const gate = getStageGate(confirmStage);
            const quickNotes = isZh ? confirmStage.quickNotesZh : confirmStage.quickNotesRu;
            const outcomeOptions = isZh ? confirmStage.outcomeOptionsZh : confirmStage.outcomeOptionsRu;
            const submitting = busyStage === confirmStage.code;
            const isWarnBox = gate.blocked || gate.warning;
            return (
              <View style={styles.modalCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.modalTitle}>
                    {isZh ? `阶段完工确认 · ${confirmStage.ctaZh}` : `Подтверждение этапа · ${confirmStage.ctaRu}`}
                  </Text>
                  <Pressable onPress={() => setConfirmStage(null)}>
                    <Text style={styles.modalClose}>✕</Text>
                  </Pressable>
                </View>

                <Text style={styles.modalSub}>
                  {order.number} · {isZh ? confirmStage.zh : confirmStage.ru}
                </Text>

                {/* Pre-condition Gate Box */}
                <View style={[styles.gateBox, isWarnBox ? styles.gateBoxWarn : styles.gateBoxOk]}>
                  <Text style={[styles.gateTitle, isWarnBox ? styles.gateTitleWarn : styles.gateTitleOk]}>
                    {isWarnBox ? '⚠ ' : '✓ '}
                    {isZh ? gate.titleZh : gate.titleRu}
                  </Text>
                  <Text style={styles.gateDesc}>{isZh ? gate.descZh : gate.descRu}</Text>
                  {(gate.actionRoute || gate.secondaryRoute) && (
                    <View style={styles.gateBtnRow}>
                      {gate.actionRoute && (
                        <Pressable
                          style={[styles.gateJumpBtn, isWarnBox && styles.gateJumpBtnWarn]}
                          onPress={() => {
                            const target = gate.actionRoute!;
                            setConfirmStage(null);
                            navigation.navigate(target, { orderNo: order.number });
                          }}
                        >
                          <Text style={[styles.gateJumpText, isWarnBox && { color: '#FFFFFF' }]}>
                            {isZh ? gate.actionZh : gate.actionRu}
                          </Text>
                        </Pressable>
                      )}
                      {gate.secondaryRoute && (
                        <Pressable
                          style={styles.gateJumpBtn}
                          onPress={() => {
                            const target = gate.secondaryRoute!;
                            setConfirmStage(null);
                            navigation.navigate(target, { orderNo: order.number });
                          }}
                        >
                          <Text style={styles.gateJumpText}>
                            {isZh ? gate.secondaryZh : gate.secondaryRu}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  )}
                </View>

                {!gate.blocked && (
                  <>
                    {outcomeOptions && outcomeOptions.length > 0 && (
                      <>
                        <Text style={styles.modalLabel}>
                          {isZh ? '核验 / 验收结论 *' : 'Итог проверки / приёмки *'}
                        </Text>
                        <View style={styles.quickChipWrap}>
                          {outcomeOptions.map((opt) => {
                            const act = stageOutcome === opt;
                            return (
                              <Pressable
                                key={opt}
                                style={[styles.outcomeChip, act && styles.outcomeChipActive]}
                                onPress={() => setStageOutcome(opt)}
                              >
                                <Text style={[styles.outcomeChipText, act && styles.outcomeChipTextActive]}>
                                  {opt}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </>
                    )}

                    <Text style={styles.modalLabel}>
                      {isZh ? '完工 / 交接留痕备注（写入 AuditLog）' : 'Комментарий к этапу (в журнал аудита)'}
                    </Text>
                    <View style={styles.quickChipWrap}>
                      {quickNotes.map((qn) => (
                        <Pressable
                          key={qn}
                          style={styles.quickNoteChip}
                          onPress={() => setStageNote(qn)}
                        >
                          <Text style={styles.quickNoteText}>+ {qn}</Text>
                        </Pressable>
                      ))}
                    </View>
                    <TextInput
                      style={styles.modalInput}
                      value={stageNote}
                      onChangeText={setStageNote}
                      multiline
                      placeholder={isZh ? confirmStage.placeholderZh : confirmStage.placeholderRu}
                      placeholderTextColor={THEME.colors.textSecondary}
                    />
                  </>
                )}

                <View style={styles.modalActions}>
                  <Pressable style={styles.modalCancelBtn} onPress={() => setConfirmStage(null)}>
                    <Text style={styles.modalCancelText}>{isZh ? '取消' : 'Отмена'}</Text>
                  </Pressable>
                  {!gate.blocked && (
                    <Pressable
                      style={[styles.modalConfirmBtn, submitting && { opacity: 0.6 }]}
                      disabled={submitting}
                      onPress={() => {
                        const composed = [stageOutcome, stageNote.trim()].filter(Boolean).join(' · ');
                        handleCompleteStage(confirmStage, composed);
                      }}
                    >
                      {submitting ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.modalConfirmText}>
                          {isZh ? `确认${confirmStage.ctaZh}` : `Подтвердить`}
                        </Text>
                      )}
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })()}
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  tabBar: { backgroundColor: THEME.colors.surface, borderBottomWidth: 1, borderBottomColor: THEME.colors.border, maxHeight: 46 },
  tabBarInner: { paddingHorizontal: 10, alignItems: 'center', gap: 4 },
  tabItem: { paddingHorizontal: 12, paddingVertical: 11, borderBottomWidth: 2.5, borderBottomColor: 'transparent' },
  tabItemActive: { borderBottomColor: THEME.colors.primary },
  tabText: { fontSize: 12.5, fontWeight: '600', color: THEME.colors.textSecondary },
  tabTextActive: { color: THEME.colors.primary, fontWeight: '800' },
  body: { padding: 16, gap: 12, paddingBottom: 32 },
  summaryCard: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 14, padding: 14, gap: 7 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  summaryTitle: { fontSize: 15.5, fontWeight: '800', color: THEME.colors.text, flex: 1 },
  summaryMeta: { fontSize: 12, color: THEME.colors.textSecondary },
  progressTrack: { height: 7, borderRadius: 4, backgroundColor: THEME.colors.border, overflow: 'hidden', marginTop: 2 },
  progressFill: { height: 7, backgroundColor: THEME.colors.primary },
  quickRow: { flexDirection: 'row', gap: 8 },
  quickBtn: { flex: 1, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  quickText: { fontSize: 12, fontWeight: '700', color: THEME.colors.text },
  stageCard: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 13, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 11 },
  stageCurrent: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary, borderWidth: 1.5 },
  dot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: THEME.colors.successBg },
  dotCur: { backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: THEME.colors.primary },
  dotIdle: { backgroundColor: THEME.colors.background },
  stageTitle: { fontSize: 13.5, fontWeight: '700', color: THEME.colors.text },
  stageSub: { fontSize: 11.5, color: THEME.colors.textSecondary, marginTop: 2 },
  stageCta: { backgroundColor: THEME.colors.highlightBg, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 8 },
  stageCtaText: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 13, padding: 14, gap: 6 },
  primaryBtn: { minHeight: 46, borderRadius: 12, backgroundColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  waitingBadge: { backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8 },
  waitingBadgeText: { fontSize: 11, fontWeight: '700', color: THEME.colors.textSecondary },
  lockedBadge: { backgroundColor: THEME.colors.background, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8 },
  lockedBadgeText: { fontSize: 11, fontWeight: '600', color: THEME.colors.textMuted },
  prepCta: { backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.highlightBorder, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8 },
  prepCtaText: { fontSize: 11, fontWeight: '700', color: THEME.colors.primary },
  doneLabel: { fontSize: 11, fontWeight: '700', color: THEME.colors.success },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.48)', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: THEME.colors.surface, borderRadius: 16, padding: 16, gap: 10, borderWidth: 1, borderColor: THEME.colors.border },
  modalTitle: { fontSize: 15, fontWeight: '800', color: THEME.colors.text, flex: 1 },
  modalClose: { fontSize: 16, fontWeight: '700', color: THEME.colors.textSecondary, paddingHorizontal: 6 },
  modalSub: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  gateBox: { borderRadius: 11, padding: 11, gap: 5, borderWidth: 1 },
  gateBoxOk: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.highlightBorder },
  gateBoxWarn: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  gateTitle: { fontSize: 12.5, fontWeight: '800' },
  gateTitleOk: { color: THEME.colors.primary },
  gateTitleWarn: { color: '#B45309' },
  gateDesc: { fontSize: 11.5, color: THEME.colors.textSecondary, lineHeight: 16 },
  gateBtnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  gateJumpBtn: { alignSelf: 'flex-start', paddingHorizontal: 11, paddingVertical: 6, borderRadius: 8, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: THEME.colors.primary },
  gateJumpBtnWarn: { backgroundColor: '#D97706', borderColor: '#D97706' },
  gateJumpText: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  outcomeChip: { backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  outcomeChipActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary, borderWidth: 1.5 },
  outcomeChipText: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.textSecondary },
  outcomeChipTextActive: { color: THEME.colors.primary },
  modalLabel: { fontSize: 12, fontWeight: '700', color: THEME.colors.text },
  quickChipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  quickNoteChip: { backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5 },
  quickNoteText: { fontSize: 11, fontWeight: '600', color: THEME.colors.textSecondary },
  modalInput: { backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 9, minHeight: 68, textAlignVertical: 'top', fontSize: 13, color: THEME.colors.text },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  modalCancelBtn: { flex: 1, minHeight: 42, borderRadius: 10, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, alignItems: 'center', justifyContent: 'center' },
  modalCancelText: { fontSize: 13, fontWeight: '700', color: THEME.colors.textSecondary },
  modalConfirmBtn: { flex: 1.4, minHeight: 42, borderRadius: 10, backgroundColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center' },
  modalConfirmText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
});
