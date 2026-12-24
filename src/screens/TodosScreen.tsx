import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { THEME } from '../theme/theme';
import { TodoCategoryKey } from '../types/models';
import { RBAC } from '../utils/rbac';
import { buildCategorizedTodos } from '../utils/todoBuilder';

type FilterKey = 'all' | TodoCategoryKey;

const CAT_OPTIONS: { k: TodoCategoryKey; zh: string; ru: string }[] = [
  { k: 'overdue', zh: '紧急/逾期', ru: 'Срочно' },
  { k: 'rfq', zh: '询报价', ru: 'RFQ' },
  { k: 'order', zh: '订单/物流', ru: 'Заказы' },
  { k: 'doc', zh: '报关单证', ru: 'Документы' },
  { k: 'finance', zh: '跨境结算', ru: 'Оплаты' },
];

export const TodosScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const {
    lang,
    role,
    incidents,
    documents,
    payments,
    orders,
    syncQueue,
    dashboard,
    customTodos,
    completedTodoIds,
    toggleTodoDone,
    restoreAllTodos,
    addCustomTodo,
    deleteCustomTodo,
    isSyncing,
    refreshLiveData,
  } = useApp();
  const isZh = lang === 'zh';

  const initialCat: FilterKey = route?.params?.category || 'all';
  const [filter, setFilter] = useState<FilterKey>(initialCat);
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<'priority' | 'category'>('priority');
  const [showAddForm, setShowAddForm] = useState(Boolean(route?.params?.openCreate));
  const [showCompleted, setShowCompleted] = useState(false);

  // New custom todo form state
  const [newTitle, setNewTitle] = useState('');
  const [newOrderNo, setNewOrderNo] = useState('');
  const [newCat, setNewCat] = useState<TodoCategoryKey>('order');
  const [newUrgent, setNewUrgent] = useState(false);

  const allTodos = useMemo(
    () =>
      buildCategorizedTodos({
        incidents,
        documents,
        payments,
        orders,
        syncQueue,
        customTodos,
        dashboard,
        role,
        isZh,
      }),
    [incidents, documents, payments, orders, syncQueue, customTodos, dashboard, role, isZh]
  );

  const activeTodos = useMemo(
    () => allTodos.filter((t) => !completedTodoIds.includes(t.id)),
    [allTodos, completedTodoIds]
  );
  const doneTodos = useMemo(
    () => allTodos.filter((t) => completedTodoIds.includes(t.id)),
    [allTodos, completedTodoIds]
  );

  const filteredActive = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = activeTodos.filter((t) => {
      const catOk =
        filter === 'all'
          ? true
          : filter === 'overdue'
          ? t.urgent || t.category === 'overdue'
          : t.category === filter;
      const qOk =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.meta.toLowerCase().includes(q) ||
        t.badgeLabel.toLowerCase().includes(q);
      return catOk && qOk;
    });
    if (sortMode === 'category') {
      return [...list].sort((a, b) => a.category.localeCompare(b.category) || a.priority - b.priority);
    }
    return list;
  }, [activeTodos, filter, query, sortMode]);

  const allowedCats = useMemo(() => RBAC.allowedTodoCategories(role), [role]);
  const chips: { k: FilterKey; zh: string; ru: string; count: number; alert?: boolean }[] = [
    { k: 'all' as const, zh: '全部', ru: 'Все', count: activeTodos.length },
    {
      k: 'overdue' as const,
      zh: '紧急/逾期',
      ru: 'Срочно',
      count: activeTodos.filter((t) => t.urgent || t.category === 'overdue').length,
      alert: true,
    },
    { k: 'rfq' as const, zh: '询报价', ru: 'RFQ', count: activeTodos.filter((t) => t.category === 'rfq').length },
    { k: 'order' as const, zh: '订单/物流', ru: 'Заказы', count: activeTodos.filter((t) => t.category === 'order').length },
    { k: 'doc' as const, zh: '报关单证', ru: 'Документы', count: activeTodos.filter((t) => t.category === 'doc').length },
    { k: 'finance' as const, zh: '跨境结算', ru: 'Оплаты', count: activeTodos.filter((t) => t.category === 'finance').length },
  ].filter((c) => c.k === 'all' || allowedCats.includes(c.k));

  const handleCreate = () => {
    const clean = newTitle.trim();
    if (!clean) {
      feedback.toast(
        'warning',
        isZh ? '请输入待办内容' : 'Введите текст задачи',
        isZh ? '待办标题不能为空' : 'Название задачи не может быть пустым'
      );
      return;
    }
    addCustomTodo({
      title: clean,
      category: newCat,
      orderNo: newOrderNo.trim() || undefined,
      urgent: newUrgent,
    });
    setNewTitle('');
    setNewOrderNo('');
    setNewUrgent(false);
    setShowAddForm(false);
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '分类待办中心' : 'Центр задач по категориям'} onBack={() => navigation.goBack()} />

      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={isSyncing} onRefresh={refreshLiveData} />}
      >
        {/* Search + Sort + Add Action Row */}
        <View style={styles.toolbar}>
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder={isZh ? '搜索订单号、单证或关键词…' : 'Поиск по номеру заказа или теме…'}
            placeholderTextColor={THEME.colors.textMuted}
          />
          <Pressable
            style={styles.addBtn}
            onPress={() => setShowAddForm((v) => !v)}
          >
            <Text style={styles.addBtnText}>{showAddForm ? (isZh ? '收起' : 'Скрыть') : isZh ? '+ 新建' : '+ Задача'}</Text>
          </Pressable>
        </View>

        {/* Collapsible Custom Todo Form */}
        {showAddForm && (
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>{isZh ? '新建自定义跟进待办（本地持久化）' : 'Новая личная задача (сохраняется локально)'}</Text>
            <TextInput
              style={styles.input}
              value={newTitle}
              onChangeText={setNewTitle}
              placeholder={isZh ? '例如：催促黑龙江纺织确认装箱单' : 'Например: уточнить упаковочный лист'}
              placeholderTextColor={THEME.colors.textMuted}
            />
            <TextInput
              style={styles.input}
              value={newOrderNo}
              onChangeText={setNewOrderNo}
              placeholder={isZh ? '关联订单号（选填，如 TR-2026-0418）' : 'Номер заказа (необяз., напр. TR-2026-0418)'}
              placeholderTextColor={THEME.colors.textMuted}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {CAT_OPTIONS.map((c) => {
                const act = newCat === c.k;
                return (
                  <Pressable
                    key={c.k}
                    style={[styles.chip, act && styles.chipActive]}
                    onPress={() => setNewCat(c.k)}
                  >
                    <Text style={[styles.chipText, act && styles.chipTextActive]}>{isZh ? c.zh : c.ru}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.rowBetween}>
              <Pressable
                style={[styles.urgentToggle, newUrgent && styles.urgentToggleOn]}
                onPress={() => setNewUrgent((v) => !v)}
              >
                <Text style={[styles.urgentToggleText, newUrgent && { color: THEME.colors.error }]}>
                  {newUrgent ? (isZh ? '🔴 已标记紧急' : '🔴 Срочно') : isZh ? '⚪ 标记为紧急' : '⚪ Отметить срочной'}
                </Text>
              </Pressable>
              <Pressable style={styles.saveBtn} onPress={handleCreate}>
                <Text style={styles.saveBtnText}>{isZh ? '保存待办' : 'Сохранить'}</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Category Filter Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {chips.map((c) => {
            const act = filter === c.k;
            const isRed = Boolean(c.alert && c.count > 0 && !act);
            return (
              <Pressable
                key={c.k}
                style={[
                  styles.chip,
                  act && styles.chipActive,
                  isRed && { backgroundColor: THEME.colors.errorBg, borderColor: '#FECACA' },
                ]}
                onPress={() => setFilter(c.k)}
              >
                <Text
                  style={[
                    styles.chipText,
                    act && styles.chipTextActive,
                    isRed && { color: THEME.colors.error, fontWeight: '700' },
                  ]}
                >
                  {isZh ? `${c.zh} (${c.count})` : `${c.ru} (${c.count})`}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Sort & Count Row */}
        <View style={styles.rowBetween}>
          <Text style={styles.subInfo}>
            {isZh ? `待办共 ${filteredActive.length} 项` : `Активных задач: ${filteredActive.length}`}
          </Text>
          <Pressable
            onPress={() => setSortMode((m) => (m === 'priority' ? 'category' : 'priority'))}
          >
            <Text style={styles.sortLink}>
              ⇅ {sortMode === 'priority'
                ? isZh ? '当前：按紧急度排序' : 'Сорт.: по срочности'
                : isZh ? '当前：按业务分类排序' : 'Сорт.: по категориям'}
            </Text>
          </Pressable>
        </View>

        {/* Active Todo List */}
        {filteredActive.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              {query.trim()
                ? isZh ? '未找到匹配的待办事项' : 'Задачи по запросу не найдены'
                : isZh ? '🎉 当前分类待办已全部清零！' : '🎉 Все задачи в этой категории выполнены!'}
            </Text>
          </View>
        ) : (
          filteredActive.map((item) => (
            <View
              key={item.id}
              style={[
                styles.taskCard,
                {
                  borderLeftWidth: 4,
                  borderLeftColor: item.urgent
                    ? THEME.colors.error
                    : item.category === 'finance'
                    ? THEME.colors.warning
                    : THEME.colors.primary,
                },
              ]}
            >
              <View style={styles.rowBetween}>
                <StatusPill label={item.badgeLabel} variant={item.badgeVariant} />
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {item.isCustom && (
                    <Pressable style={styles.delChip} onPress={() => deleteCustomTodo(item.id)}>
                      <Text style={styles.delChipText}>{isZh ? '删除' : 'Удал.'}</Text>
                    </Pressable>
                  )}
                  <Pressable style={styles.doneChip} onPress={() => toggleTodoDone(item.id)}>
                    <Text style={styles.doneChipText}>✓ {isZh ? '已办' : 'Готово'}</Text>
                  </Pressable>
                </View>
              </View>
              <Text style={styles.taskTitle}>{item.title}</Text>
              <Text style={styles.taskMeta}>{item.meta}</Text>
              {item.targetRoute && (
                <View style={styles.cardFooter}>
                  <Pressable
                    style={styles.goBtn}
                    onPress={() => navigation.navigate(item.targetRoute, item.targetParams)}
                  >
                    <Text style={styles.goBtnText}>{isZh ? '立即处理 →' : 'Перейти к задаче →'}</Text>
                  </Pressable>
                </View>
              )}
            </View>
          ))
        )}

        {/* Completed Section */}
        {doneTodos.length > 0 && (
          <View style={styles.doneSection}>
            <View style={styles.rowBetween}>
              <Pressable onPress={() => setShowCompleted((v) => !v)}>
                <Text style={styles.doneHeader}>
                  {showCompleted ? '▾' : '▸'} {isZh ? `已完成待办 (${doneTodos.length})` : `Выполненные (${doneTodos.length})`}
                </Text>
              </Pressable>
              <Pressable onPress={restoreAllTodos}>
                <Text style={styles.restoreLink}>{isZh ? '全部恢复' : 'Восстановить все'}</Text>
              </Pressable>
            </View>

            {showCompleted &&
              doneTodos.map((item) => (
                <View key={item.id} style={styles.doneRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.doneTitle}>{item.title}</Text>
                    <Text style={styles.taskMeta}>{item.meta}</Text>
                  </View>
                  <Pressable style={styles.undoBtn} onPress={() => toggleTodoDone(item.id)}>
                    <Text style={styles.undoText}>{isZh ? '撤销' : 'Вернуть'}</Text>
                  </Pressable>
                </View>
              ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 12, paddingBottom: 32 },
  toolbar: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  searchInput: {
    flex: 1,
    minHeight: 42,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    fontSize: 13.5,
    color: THEME.colors.text,
  },
  addBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 11,
    backgroundColor: THEME.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  formCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    borderRadius: 13,
    padding: 13,
    gap: 9,
  },
  formTitle: { fontSize: 13, fontWeight: '800', color: THEME.colors.primary },
  input: {
    minHeight: 40,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 9,
    paddingHorizontal: 10,
    fontSize: 13,
    color: THEME.colors.text,
  },
  urgentToggle: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  urgentToggleOn: { backgroundColor: THEME.colors.errorBg, borderColor: '#FECACA' },
  urgentToggleText: { fontSize: 12, fontWeight: '700', color: THEME.colors.textSecondary },
  saveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: THEME.colors.primary,
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  chipRow: { gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  chipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  subInfo: { fontSize: 12, fontWeight: '700', color: THEME.colors.textSecondary },
  sortLink: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  emptyCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 13,
    padding: 20,
    alignItems: 'center',
  },
  emptyText: { fontSize: 13, color: THEME.colors.textSecondary, textAlign: 'center' },
  taskCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 13,
    padding: 13,
    gap: 6,
  },
  doneChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  doneChipText: { fontSize: 11, fontWeight: '700', color: THEME.colors.textSecondary },
  delChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: THEME.colors.errorBg,
  },
  delChipText: { fontSize: 11, fontWeight: '700', color: THEME.colors.error },
  taskTitle: { fontSize: 14, fontWeight: '700', color: THEME.colors.text },
  taskMeta: { fontSize: 11.5, color: THEME.colors.textSecondary },
  cardFooter: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 2 },
  goBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: THEME.colors.highlightBg,
  },
  goBtnText: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary },
  doneSection: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 13,
    padding: 12,
    gap: 8,
  },
  doneHeader: { fontSize: 13, fontWeight: '800', color: THEME.colors.textSecondary },
  restoreLink: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary },
  doneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.divider,
  },
  doneTitle: { fontSize: 13, color: THEME.colors.textMuted, textDecorationLine: 'line-through' },
  undoBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: THEME.colors.highlightBg,
  },
  undoText: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
});
