import axios from 'axios';

export const TOKEN_KEY = 'hms_token';
export const USER_KEY = 'hms_user';

export const api = axios.create({
  baseURL: '/api',
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      if (!window.location.pathname.startsWith('/login')) {
        window.location.assign('/login');
      }
    }
    return Promise.reject(error);
  },
);

export function apiError(error, fallback = 'Something went wrong') {
  const response = error.response?.data;
  if (response?.details?.length) {
    return response.details.map((detail) => detail.message).join(', ');
  }
  return response?.message || error.message || fallback;
}

export async function fetchAll(url, params = {}) {
  const response = await api.get(url, { params: { limit: 500, ...params } });
  return response.data.data;
}
