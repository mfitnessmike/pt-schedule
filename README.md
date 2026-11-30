# PT 일일 스케줄 — 웹사이트 버전 (Supabase + Vercel)

Claude에서 만든 "PT 일일 스케줄" 페이지를 내 웹사이트로 옮긴 버전이에요.
화면과 기능은 그대로이고, 데이터 저장과 로그인만 Supabase로 바뀌었어요.

## 파일 구성

| 파일 | 하는 일 |
|---|---|
| `index.html` | 화면 뼈대 |
| `style.css` | 디자인 |
| `app.js` | 스케줄·회원·정산 기능 (원래 페이지 코드 그대로) |
| `supabase-shim.js` | 로그인 화면, 계정 관리, Supabase 저장 연결 |
| `config.js` | **내 Supabase 주소와 키를 넣는 곳** |
| `supabase/schema.sql` | 테이블과 권한 만들기 (한 번만 실행) |
| `supabase/seed.sql` | 기존 데이터 옮기기: 지점 이름, 트레이너 8명, 11월 목표 |

---

## 1. Supabase 준비 (약 5분)

1. Supabase 대시보드에서 내 프로젝트를 열어요.
2. 왼쪽 메뉴 **SQL Editor** → **New query**
3. `supabase/schema.sql` 내용을 전부 붙여 넣고 **Run**
4. 새 쿼리를 열고 `supabase/seed.sql` 내용을 붙여 넣고 **Run**
5. **Project Settings → API** (또는 **Data API / API Keys**)에서 두 값을 복사해요.
   - Project URL → `https://xxxx.supabase.co`
   - anon public 키 (또는 `sb_publishable_...`로 시작하는 Publishable key)
6. `config.js`를 열어 두 값을 붙여 넣어요.

```js
window.PT_CONFIG = {
  url: 'https://xxxx.supabase.co',
  anonKey: '복사한 anon 키'
};
```

> ⚠️ `service_role` / `secret` 키는 절대 넣지 마세요. 그 키는 모든 권한을 가진 관리자 키예요.

## 2. GitHub에 올리기

1. GitHub에서 **New repository** → 이름 예: `pt-schedule` → **Create**
2. **uploading an existing file** 링크를 누르고, 이 폴더의 파일과 `supabase` 폴더를 통째로 끌어다 놓아요.
3. **Commit changes**

## 3. Vercel로 사이트 열기

1. vercel.com → **GitHub로 로그인**
2. **Add New… → Project** → 방금 만든 저장소를 **Import**
3. Framework Preset은 **Other**, 나머지 설정은 그대로 두고 **Deploy**
4. 1분쯤 지나면 `https://pt-schedule-xxxx.vercel.app` 같은 주소가 생겨요.

이제 GitHub에서 파일을 고치면 Vercel이 알아서 다시 배포해요.

## 4. Supabase에 사이트 주소 알려주기

가입 확인 메일과 비밀번호 재설정 링크가 내 사이트로 돌아오게 하는 설정이에요.

1. Supabase → **Authentication → URL Configuration**
2. **Site URL**에 Vercel 주소를 넣어요. 예: `https://pt-schedule-xxxx.vercel.app`
3. **Redirect URLs**에도 같은 주소를 추가하고 저장해요.

## 5. 계정 만들기

1. **원장님이 맨 먼저** 사이트에서 "가입하기"를 해요. 첫 가입자는 자동으로 원장(관리자)이 돼요.
2. 확인 메일의 링크를 누른 뒤 로그인해요.
3. 트레이너들에게 사이트 주소를 보내 각자 가입하게 해요. 처음에는 "승인 대기" 상태예요.
4. 원장님 화면 오른쪽 위 **계정 관리**에서 각 사람을 **트레이너**로 바꾸면 바로 쓸 수 있어요.
5. 트레이너는 처음 들어왔을 때 자기 이름을 한 번 골라요. 원래 페이지와 같은 방식이에요.

그만둔 직원은 **계정 관리**에서 "승인 대기"로 되돌리면 접근이 막혀요.

---

## 권한 정리

| | 원장 | 트레이너 | 승인 대기 |
|---|---|---|---|
| 스케줄·회원권·비고 보기/수정 | ✅ | ✅ | ❌ |
| 센터 설정 (지점 이름, 트레이너 추가·삭제), 수업료 비율 | ✅ | ❌ | ❌ |
| 정산 보기 | 전체 | 자기 것만 | ❌ |
| 계정 승인 | ✅ | ❌ | ❌ |

이 권한은 화면에서만 막는 게 아니라 Supabase 데이터베이스가 직접 막아요 (RLS).

## 알아 두면 좋은 것

- **가입 확인 메일**: Supabase 기본 메일 발송은 한 시간에 몇 통으로 제한돼요. 트레이너 여러 명이 한꺼번에 가입하다 메일이 안 오면, **Authentication → Sign In / Providers → Email**에서 "Confirm email"을 끄세요. 그러면 확인 메일 없이 바로 가입돼요. 대신 원장님 승인 단계가 있어서 아무나 쓸 수는 없어요.
- **무료 플랜**: Supabase 무료 프로젝트는 일주일 동안 아무도 접속하지 않으면 일시 정지돼요. 매일 쓰면 문제없어요.
- **도메인 연결**: Vercel 프로젝트 → **Settings → Domains**에서 산 도메인을 추가하고, 안내대로 DNS를 설정해요. 그다음 4번의 Site URL도 새 도메인으로 바꿔 주세요.
- **원래 Claude 페이지에서 바뀐 점**: 로그인 화면과 계정 관리가 생겼어요. 회원 줄을 눌러 상세를 펼칠 때 오류가 나던 부분도 고쳤어요.
- **기존 데이터**: 원래 페이지에 있던 일정과 회원권은 테스트 입력뿐이라 옮기지 않았어요. 수정 이력과 트레이너 이름 연결은 계정이 새로 바뀌기 때문에 처음부터 다시 시작해요.
