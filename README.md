# SUBTYPE Route Builder

[웹에서 열기](https://s3h0726.github.io/subtype-route-builder/) · [원본 게임](https://github.com/s3h0726/SUBTYPE)

한국 노선 검색, 경로 확인, 원본 JSON 역추출, 복제와 일괄 등록을 위한 브라우저 도구입니다. 사용자가 입력한 자료는 서버에 업로드하지 않습니다. 작업 목록은 새로고침 전에 사용법 메뉴에서 JSON으로 저장하세요.

## 등록

1. 양식 ZIP으로 CSV·JSON을 준비하거나 기존 노선을 복제합니다. XML은 각 행 아래에 양식과 같은 필드명을 사용합니다.
2. 계통과 정차 순서 및 실제 경로를 확인합니다. 초안에는 실제 출처와 운행 근거가 필요합니다.
3. 작업 목록에서 등록 대상을 체크하고 검사 및 PATCH 생성을 클릭합니다.
4. ZIP의 REPORT 안에 있는 SHA와 변경 전 해시를 확인하고 PATCH 내부 파일만 수동 반영합니다. BACKUP은 수정 전 원본입니다.

한국 정식 신규 노선에 한해 증분 생성합니다. 기존 ID 변경, 전체 원본 재빌드, 외부 지도 도로 스냅, 개별 사용자 자료의 실제 게임 실행 검사는 지원하지 않습니다. 2km 초과 희소 선로는 별도 검증이 필요합니다.

## 목록 갱신

GitHub Actions의 Build, verify and publish Route Builder에서 Run workflow를 실행하면 SUBTYPE main의 새 스냅샷으로 검사 후 배포합니다. 실행 중 선택된 노선의 상세 파일은 동일한 SHA의 GitHub 원본에서 읽습니다. SUBTYPE 데이터의 원 출처와 이용 조건은 각 노선의 sourceRefs를 따릅니다. 원본 코드의 MIT 라이선스는 배포본의 LICENSE.txt에 포함합니다.
