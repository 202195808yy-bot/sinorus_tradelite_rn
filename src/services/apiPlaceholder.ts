import axios from 'axios';

/**
 * Задание №3 (Подключить мобильное приложение к серверу)
 * 在第三阶段将 BASE_URL 指向 Django REST Framework 服务端地址，并挂载 JWT 拦截器。
 */
export const apiClient = axios.create({
  baseURL: 'https://api.sinorus-tradelite.local/api/v1',
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

// TODO (Задание №3): 添加请求拦截器，从 expo-secure-store 读取 JWT 令牌写入 Authorization 头
export async function fetchTasksFromServer() {
  // return (await apiClient.get('/tasks/')).data;
  return [];
}
