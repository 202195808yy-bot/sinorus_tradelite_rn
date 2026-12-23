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
