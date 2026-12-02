export const API = import.meta.env.VITE_API_URL || '/api';
export const tok = () => localStorage.getItem('mt_token') || sessionStorage.getItem('mt_token') || '';
export const clearTok = () => { localStorage.removeItem('mt_token'); sessionStorage.removeItem('mt_token'); };
export const setTok = (t, remember) => { clearTok(); (remember ? localStorage : sessionStorage).setItem('mt_token', t); };
export async function req(path, method = 'GET', body) {
  const r = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok() }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && tok()) window.dispatchEvent(new Event('mt-logout'));
  if (!r.ok) throw new Error(j.error || 'Request failed');
  return j;
}
