import { Lang, UserRole } from '../types/models';

export const TRANSLATIONS = {
  zh: {
    appName: 'SinoRus TradeLite',
    appSub: '中俄跨境贸易轻量化协同平台',
    tabs: { tasks: '工作台', orders: '订单', messages: '消息', more: '我的' },
    login: {
      emailLabel: '工作邮箱（登录账号）',
      passwordLabel: '登录密码',
      submit: '登录系统 →',
      biometric: '生物识别快速登录 (CH-02)',
      biometricOk: '生物识别验证通过',
      biometricMsg: '已通过本地加密令牌恢复会话',
    },
    home: {
      greeting: '你好，伊万（采购商 R1）',
      pending: '待处理事项',
      activeOrders: '进行中订单',
      todayTasks: '今日待办列表',
      scan: '扫码识别',
      newRfq: '+ 发起询价',
      tracking: '运输跟踪',
      offline: '离线队列',
    },
    common: {
      back: '返回',
      cancel: '取消',
      saved: '已保存',
      switchLang: 'Русский',
    },
  },
  ru: {
    appName: 'SinoRus TradeLite',
    appSub: 'Платформа сделок Россия — Китай',
    tabs: { tasks: 'Задачи', orders: 'Заказы', messages: 'Сообщения', more: 'Ещё' },
    login: {
      emailLabel: 'Рабочая почта (логин)',
      passwordLabel: 'Пароль',
      submit: 'Войти в систему →',
      biometric: 'Быстрый вход по биометрии (CH-02)',
      biometricOk: 'Биометрия подтверждена',
      biometricMsg: 'Сессия восстановлена из защищённого хранилища',
    },
    home: {
      greeting: 'Добрый день, Иван (Покупатель R1)',
      pending: 'Требуют внимания',
      activeOrders: 'Активных сделок',
      todayTasks: 'Задачи на сегодня',
      scan: 'Сканер',
      newRfq: '+ Запрос',
      tracking: 'Маршрут',
      offline: 'Офлайн',
    },
    common: {
      back: 'Назад',
      cancel: 'Отмена',
      saved: 'Сохранено',
      switchLang: '中文',
    },
  },
};

export function useT(lang: Lang) {
  return TRANSLATIONS[lang];
}


const HAS_CJK = /[\u4e00-\u9fff]/;
const HAS_CYR = /[\u0400-\u04ff]/;

export function mapBackendRole(code?: string): UserRole {
  const c = (code || '').trim().toLowerCase();
  if (c === 'supplier' || c === 'r2_supplier') return 'R2_SUPPLIER';
  if (c === 'logistics' || c === 'r3_logistics') return 'R3_LOGISTICS';
  if (c === 'customs' || c === 'r4_customs') return 'R4_CUSTOMS';
  if (c === 'finance' || c === 'r5_finance') return 'R5_FINANCE';
  if (c === 'admin' || c === 'r6_admin') return 'R6_ADMIN';
  return 'R1_BUYER';
}

export function getRoleLabel(role: UserRole, lang: Lang): string {
  const isZh = lang === 'zh';
  switch (role) {
    case 'R1_BUYER':
      return isZh ? 'R1 采购商' : 'R1 Закупщик';
    case 'R2_SUPPLIER':
      return isZh ? 'R2 供应商' : 'R2 Поставщик';
    case 'R3_LOGISTICS':
      return isZh ? 'R3 物流商' : 'R3 Логист';
    case 'R4_CUSTOMS':
      return isZh ? 'R4 报关员' : 'R4 Таможня';
    case 'R5_FINANCE':
      return isZh ? 'R5 财务专员' : 'R5 Финансы';
    case 'R6_ADMIN':
      return isZh ? 'R6 企业管理员' : 'R6 Администратор';
  }
}

const PERM_LABELS: Record<string, { zh: string; ru: string }> = {
  'rfq.create': { zh: '发起询价', ru: 'Создание RFQ' },
  'offer.compare': { zh: '比价定标', ru: 'Сравнение КП' },
  'offer.create': { zh: '提交报价', ru: 'Подача КП' },
  'order.sign': { zh: '签署订单', ru: 'Подпись заказа' },
  'order.execute': { zh: '履约执行', ru: 'Исполнение' },
  'order.customs': { zh: '报关放行', ru: 'Таможня' },
  'order.view': { zh: '查看订单', ru: 'Просмотр заказов' },
  'shipment.track': { zh: '物流跟踪', ru: 'Трекинг' },
  'shipment.view': { zh: '查看运单', ru: 'Просмотр отгрузок' },
  'barcode.scan': { zh: '扫码核验', ru: 'Скан-контроль' },
  'document.upload': { zh: '上传单证', ru: 'Загрузка док.' },
  'document.verify': { zh: '审核单证', ru: 'Проверка док.' },
  'document.view': { zh: '查阅单证', ru: 'Просмотр док.' },
  'payment.view': { zh: '查看结算', ru: 'Просмотр оплат' },
  'payment.confirm': { zh: '确认收付款', ru: 'Подтв. оплаты' },
  'chat.send': { zh: '双语沟通', ru: 'Чат RU↔ZH' },
  'offline.sync': { zh: '离线同步', ru: 'Офлайн-синк' },
  'admin.manage': { zh: '企业管理', ru: 'Администрирование' },
};

export function getPermissionLabel(perm: string, lang: Lang): string {
  const entry = PERM_LABELS[perm];
  if (entry) return lang === 'zh' ? entry.zh : entry.ru;
  return perm;
}

export function localizeApiMessage(raw: string, lang: Lang): string {
  const s = (raw || '').trim();
  const isZh = lang === 'zh';
  const low = s.toLowerCase();

  // Prefer backend's exact bilingual message (preserves remaining attempts / lockout minutes)
  if (s.includes(' / ')) {
    const parts = s.split(' / ').map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      if (isZh) return parts.find((p) => HAS_CJK.test(p)) || parts[parts.length - 1];
      return parts.find((p) => HAS_CYR.test(p)) || parts[0];
    }
  }

  if (
    s === 'INVALID_CREDENTIALS' ||
    low.includes('no active account') ||
    low.includes('invalid credentials') ||
    low.includes('unable to log in') ||
    low.includes('неверный логин') ||
    low.includes('密码错误')
  ) {
    return isZh ? '账号或密码错误，请核对后重试' : 'Неверный логин или пароль. Повторите попытку.';
  }
  if (s === 'INVALID_OTP' || low.includes('otp')) {
    return isZh ? '一次性验证码错误或已过期，请重新获取' : 'Неверный или просроченный код OTP.';
  }
  if (low.includes('too many') || low.includes('locked') || low.includes('429')) {
    return isZh ? '登录尝试次数过多，账号已临时锁定，请稍后再试' : 'Слишком много попыток входа. Аккаунт временно заблокирован.';
  }
  return s || (isZh ? '操作失败，请稍后重试' : 'Ошибка выполнения запроса');
}

const INCIDENT_PHRASE_MAP: { match: RegExp; zh: string; ru: string }[] = [
  {
    match: /влагозащитная обмотка|паллеты\s*№?3|мапп забайкальск/i,
    zh: '经后贝加尔斯克口岸通关前，需对 3 号托盘加做防潮缠膜加固。',
    ru: 'Требуется дополнительная влагозащитная обмотка паллеты №3 перед переходом МАПП Забайкальск.',
  },
  {
    match: /口岸查验异常待处理|инцидент на кпп/i,
    zh: '口岸查验异常待处理',
    ru: 'Инцидент на КПП ожидает обработки',
  },
  {
    match: /口岸抽检滞留|задержка на таможне.*инвойс/i,
    zh: '口岸抽检滞留，需补充装箱单与发票',
    ru: 'Задержка на таможне, требуются инвойс и упаковочный лист',
  },
  {
    match: /排队通关延误|очередь на кпп/i,
    zh: '口岸排队通关延误约 48 小时',
    ru: 'Очередь на КПП, задержка около 48 часов',
  },
  {
    match: /托盘外箱受潮破损|повреждена упаковка паллеты/i,
    zh: '3 号托盘外箱受潮破损，已现场拍照',
    ru: 'Повреждена упаковка паллеты №3, фотофиксация приложена',
  },
];

export function localizeIncidentDescription(raw: string, lang: Lang): string {
  const s = (raw || '').trim();
  if (!s) return lang === 'zh' ? '跨境履约异常待处理' : 'Инцидент по заказу ожидает обработки';
  // Split out any appended [结论] line so we translate the base description cleanly
  const lines = s.split('\n');
  const mappedLines = lines.map((line) => {
    const trimmed = line.trim();
    const isConclusion = trimmed.startsWith('[结论]') || trimmed.startsWith('[Решение]');
    const body = trimmed.replace(/^\[(结论|Решение)\]\s*/, '');
    let translated = body;
    for (const rule of INCIDENT_PHRASE_MAP) {
      if (rule.match.test(body)) {
        translated = lang === 'zh' ? rule.zh : rule.ru;
        break;
      }
    }
    if (isConclusion) {
      return `${lang === 'zh' ? '[结论]' : '[Решение]'} ${translated}`;
    }
    return translated;
  });
  return mappedLines.join('\n');
}

export function localizeNotificationText(raw: string, lang: Lang): string {
  let s = localizeApiMessage(raw, lang);
  const isZh = lang === 'zh';

  if (isZh) {
    // Russian notification titles -> Chinese
    s = s.replace(/Новое сообщение по заказу\s+([A-Za-z0-9-]+)/gi, '订单 $1 收到新消息');
    s = s.replace(/Инцидент по заказу\s+([A-Za-z0-9-]+)/gi, '订单 $1 异常预警');
    s = s.replace(/Заказ\s+([A-Za-z0-9-]+)\s*:?/gi, '订单 $1：');
    s = s.replace(/Кол-во\s*\/\s*数量\s*:?/gi, '数量：');
    s = s.replace(/Док\s*\/\s*箱唛\s*:?/gi, '运单号：');
    s = s.replace(/Documents verified and approved/gi, '单证已核验通过');
    s = s.replace(/Shipment dispatched/gi, '货物已装车发运');
    s = s.replace(/Payment confirmed/gi, '款项已确认到账');
    s = s.replace(/Ван Лэй\s*\(王磊\)/g, '王磊');
    s = s.replace(/Ли Вэй\s*\(Li Wei\)/g, '李伟');
    s = s.replace(/Чжао Мин\s*\(赵明\)/g, '赵明');
    s = s.replace(/Чэнь Минь\s*\(陈敏\)/g, '陈敏');
    s = s.replace(/Чжан Цян\s*\(张强\)/g, '张强');
    s = s.replace(/Лю Фан\s*\(刘芳\)/g, '刘芳');
    s = s.replace(/Чжоу Минь\s*\(周敏\)/g, '周敏');
    s = s.replace(/：\s*·/g, ' ·');
  } else {
    // Chinese / English snippets -> Russian
    s = s.replace(/订单\s*([A-Za-z0-9-]+)\s*收到新消息/g, 'Новое сообщение по заказу $1');
    s = s.replace(/第\s*(\d+)\s*批已发运\s*[（(]([^）)]+)[）)]\s*[：:]\s*/g, 'Партия №$1 отгружена ($2): ');
    s = s.replace(/Кол-во\s*\/\s*数量\s*:?/gi, 'Кол-во:');
    s = s.replace(/Док\s*\/\s*箱唛\s*:?/gi, 'Накладная:');
    s = s.replace(/运费\s*[：:]/g, 'Фрахт:');
    s = s.replace(/Documents verified and approved/gi, 'Документы проверены и одобрены');
    s = s.replace(/Shipment dispatched/gi, 'Партия отгружена');
    s = s.replace(/货物已装车发运/g, 'Партия погружена и отправлена');
    s = s.replace(/请核对商业发票和装箱单/g, 'Проверьте коммерческий инвойс и упаковочный лист');
    s = s.replace(/卖方已确认收款/g, 'Поставщик подтвердил получение оплаты');
  }
  return s.trim();
}
