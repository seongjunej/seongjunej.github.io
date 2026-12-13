# 급매 레이더

아파트 평형별 급매물 찾기. 공개 주소: https://seongjunej.github.io/geupmae/

| 데이터 | 출처 | 어디에 |
|---|---|---|
| 실거래가 | 국토부 공공데이터 API (실제) | `data/` — 저장소에 올라감, 매일 자동 갱신 |
| 매물(호가) | 네이버 부동산 (내 PC에서 수집) | `local/` — 내 PC에만, 저장소에 안 올라감 |

알려진 빈틈: 인천 검단구(2026.7 신설)는 실거래 API 지역코드를 아직 찾지 못해 빠져 있습니다.

공개 사이트에서는 매물 자리에 실거래가를 바탕으로 만든 **샘플**이 나옵니다.

## 내 PC에서 실매물로 보기

파이썬 3.9 이상만 있으면 됩니다(추가 설치 없음).

```bash
git clone https://github.com/seongjunej/seongjunej.github.io.git
cd seongjunej.github.io
python3 geupmae/tools/naver_listings.py serve
```

브라우저에 앱이 열리면 단지를 검색하거나 지역을 동까지 고른 뒤 **네이버 매물 불러오기**를 누르세요.
명령줄로도 됩니다: `python3 geupmae/tools/naver_listings.py collect 은마`

- 모은 매물은 `geupmae/local/listings.db`(SQLite)에 계속 쌓입니다. 처음 본 날·가격 변동이 기록되어,
  여러 번 돌릴수록 "새로 뜬 매물"과 "가격 인하" 판정이 정확해집니다.
- 요청 사이 1.5초씩 쉬고, 동 하나에 최대 40단지까지만 받습니다. 네이버가 막으면 멈춥니다.
- 네이버 약관은 자동 수집을 금지합니다. 개인 참고용으로만 쓰고, 모은 데이터를 공개하지 마세요.

## 급매 기준 (설정에서 바꿀 수 있음)

같은 단지·같은 평형 안에서만 비교합니다.

- **신규 급매**: 최근 3일 안에 올라온 매물이 기존 매물 최저가보다 쌈
- **저가 매물**: 가장 싼 3개 중 나머지 매물 중간값보다 5% 이상 쌈
- **실거래 이하**: 최근 3개월 실거래 중간값보다 5% 이상 쌈 (실거래 2건 이상일 때)
- 저층(1~3층)은 기본으로 비교에서 뺌

## 실거래가 갱신

`.github/workflows/geupmae-data.yml`이 매일 아침 최근 3개월치를 다시 받아 커밋합니다.
저장소 Settings → Secrets and variables → Actions에 `RTMS_KEY`(공공데이터포털 인증키)를 넣어야 동작합니다.
직접 돌리려면: `RTMS_KEY=... python3 geupmae/tools/build_data.py`
