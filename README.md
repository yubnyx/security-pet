<div align="center">

# 🐹 보안 데일리

### 보안 사고를 읽고 퀴즈를 풀면, 내 펫이 밥을 먹습니다

<a href="https://yubnyx.github.io/security-pet/"><img src="https://img.shields.io/badge/▶_지금_해_보기-ffc93c?style=for-the-badge" alt="지금 해 보기"></a>

<img src="https://img.shields.io/badge/사고-7개-2c2340" alt="사고 7개"> <img src="https://img.shields.io/badge/퀴즈-42문제-2c2340" alt="퀴즈 42문제"> <img src="https://img.shields.io/badge/가입-없음-2fb67c" alt="가입 없음"> <a href="https://github.com/yubnyx/security-pet/actions/workflows/daily.yml"><img src="https://github.com/yubnyx/security-pet/actions/workflows/daily.yml/badge.svg" alt="테스트와 배포 상태"></a>

<img src="docs/img/pets.png" width="820" alt="산타 모자를 쓴 햄스터 콩이, 왕관을 쓴 기니피그 감자, 선글라스를 쓴 레오파드 게코 망고">

**햄스터 콩이 · 기니피그 감자 · 레오파드 게코 망고** 중 한 마리를 골라 키웁니다

</div>

## 🎮 이렇게 놀아요

<table>
<tr>
<td width="330"><img src="docs/img/play.gif" width="300" alt="Log4Shell 카드를 읽고 퀴즈를 맞혀 코인을 받은 뒤 햄스터에게 산타 모자를 사 주는 화면"></td>
<td>

**1. 읽기** 📖<br>
오늘의 보안 사고를 세 줄로 읽습니다.<br>
어려운 말은 누르면 뜻이 나옵니다.

**2. 풀기** ✏️<br>
빈칸, 순서, 고르기, 수상한 로그 찾기.<br>
맞히면 10~30코인을 받습니다.

**3. 키우기** 🥕<br>
코인으로 밥을 주고, 옷과 가구를 삽니다.<br>
하루가 지나면 배가 한 칸 줄어듭니다.

</td>
</tr>
</table>

## 🗓️ 일주일 동안 만나는 사고

하루에 하나씩 나오고, 일주일이 지나면 처음부터 다시 돕니다.

| 사고 | 한 줄 요약 | 배우는 것 |
|---|---|---|
| **Log4Shell** | 기록 한 줄 남겼을 뿐인데 서버를 빼앗겼다 | 입력 다루기, 자산 목록 |
| **워너크라이** | 클릭하지 않아도 옮는 랜섬웨어 | 패치, 네트워크 나누기, 백업 |
| **SolarWinds** | 정식 업데이트에 뒷문이 들어 있었다 | 공급망 공격, DNS 기록 |
| **MOVEit** | 진짜와 한 글자 다른 파일이 숨어 있었다 | SQL 인젝션, 제로데이, 웹셸 |
| **Heartbleed** | 살아 있냐고 물었더니 비밀까지 대답했다 | 메모리 초과 읽기, 열쇠 교체 |
| **3CX** | 회사 전화 앱에 악성 코드가 딸려 왔다 | 침해 지표, 행위 기반 탐지 |
| **XZ** | 접속이 조금 느린 게 이상했다 | 의존성, 소프트웨어 재료표(SBOM) |

사고마다 **어떻게 뚫렸나 → 흔적과 막는 법 → 용어** 순서로 봅니다.

<div align="center">
<img src="docs/img/quiz.png" width="300" alt="네 줄의 접속 기록 중 Log4Shell 공격 시도를 찾아 30코인을 받은 화면">

*수상한 로그 찾기. 기록은 연습용으로 만들었습니다.*
</div>

## 💡 왜 만들었나요?

보안 자료는 양이 많고, 영어가 많고, 용어가 어렵습니다. 읽다가 그만두기 쉽고, 읽어도 잘 남지 않습니다. 그래서 하루에 하나만, 쉬운 말로, 바로 문제를 풀게 했습니다. 펫은 내일도 열어 보게 하는 장치입니다.

처음에는 매일 새 뉴스를 쓰려고 했지만 계속 쓸 사람이 없었습니다. **손대지 않아도 계속 도는 방식**으로 바꾼 것이 지금 모습입니다.

## ⚙️ 어떻게 돌아가나요?

```mermaid
flowchart LR
  A["📚 사고 7개와 퀴즈<br>content/cases.json"] --> C["🔍 검사하고 합치기<br>build.py"]
  B["📰 최신 소식<br>제목과 링크만"] --> C
  C --> D["📄 페이지 한 장<br>site/index.html"]
  D --> E["🐹 날짜로 하나 골라<br>읽고 풀고 키우기<br>game.js · app.js"]
```

- **서버도 데이터베이스도 없습니다.** 펫과 코인은 쓰는 기기의 브라우저에만 저장됩니다.
- **자동 빌드가 멈춰도 괜찮습니다.** 사고 7개가 페이지에 다 들어 있어 매일 다른 사고가 나옵니다. 오래된 소식 링크는 3일 뒤 저절로 숨겨집니다.
- **휴대폰에 앱처럼 설치됩니다.** 안드로이드는 크롬 메뉴, 아이폰은 사파리 공유 버튼에서 "홈 화면에 추가"를 누릅니다.

## 🔒 보안에 신경 쓴 것

| 걱정 | 막은 방법 |
|---|---|
| 뉴스 피드에 악성 내용이 섞여 온다 | https 링크만 받고, DTD가 든 피드는 거부하고, 글자는 모두 이스케이프 |
| 페이지에 다른 스크립트가 끼어든다 | 해시가 맞는 스크립트만 실행(CSP) |
| 저장된 코인이나 펫 값을 망가뜨린다 | 열 때마다 검사하고, 틀린 값은 기본값으로 |
| 퀴즈 내용이 잘못됐다 | 정답 번호, 링크, 용어 뜻이 빠지면 빌드를 멈춤 |

## 🛠️ 직접 돌려 보기

Python 3만 있으면 됩니다.

```bash
git clone https://github.com/yubnyx/security-pet && cd security-pet
python3 build.py --offline
python3 -m http.server 8765 -d site    # http://localhost:8765
```

<details>
<summary>테스트하기</summary>

```bash
python3 -m unittest discover tests              # 내용 검사와 페이지 만들기
node --test tests/game.test.js                  # 코인, 채점, 저장 규칙
npm i -D playwright-core && node tests/e2e.mjs  # 진짜 브라우저로 7일치 열어 보기 (Chrome 필요)
```

</details>

## 📚 자료와 만든 방법

- CISA, NVD 같은 공식 자료와 최초 보고 글을 보고 썼습니다. 카드마다 원문 링크가 있습니다.
- 매체별 이용 조건은 [SOURCES.md](SOURCES.md), 설계한 이유와 검증 과정은 [docs/PROJECT.md](docs/PROJECT.md)에 있습니다.
- AI(Claude)와 함께 만들었습니다. 틀린 내용을 찾으면 [이슈](https://github.com/yubnyx/security-pet/issues)로 알려 주세요.
