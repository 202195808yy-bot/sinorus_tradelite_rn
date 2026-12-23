import { Lang } from '../types/models';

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

export function localizeApiMessage(raw: string, lang: Lang): string {
  const s = (raw || '').trim();
  const isZh = lang === 'zh';
  const low = s.toLowerCase();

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
    return isZh ? '尝试次数过多，请稍后再试' : 'Слишком много попыток входа. Попробуйте позже.';
  }
  if (s.includes(' / ')) {
    const parts = s.split(' / ').map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      if (isZh) return parts.find((p) => HAS_CJK.test(p)) || parts[parts.length - 1];
      return parts.find((p) => HAS_CYR.test(p)) || parts[0];
    }
  }
  return s || (isZh ? '操作失败，请稍后重试' : 'Ошибка выполнения запроса');
}
