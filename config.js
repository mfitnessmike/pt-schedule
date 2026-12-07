// Supabase 연결 정보 (FITNESS M 충정로점)
// anon/publishable 키는 웹페이지에 넣어도 되는 공개용 키예요.
// service_role / secret 키는 절대 여기에 넣지 마세요.
window.PT_CONFIG = {
  url: 'https://svamvvyuaevlcfyhmmmq.supabase.co',
  anonKey: 'sb_publishable_3qwSSE-xl8123KLNAGRRog_Qn7epe-f'
};
// 새 버전 화면도 같은 정보를 읽을 수 있게 한 번 더 적어 둬요.
window.APP_CONFIG = {
  SUPABASE_URL: window.PT_CONFIG.url,
  SUPABASE_ANON_KEY: window.PT_CONFIG.anonKey
};
