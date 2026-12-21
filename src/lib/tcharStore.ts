// TRPG 캐릭터 리스트 (v1.9 신규) — 1:1 인장 카드 + 표정별 스탠딩/차분 전환
// 표정마다 원본 이미지(인장·스탠딩 무관)와 1:1 썸네일 위치(크롭)를 저장 —
// 카드 메인은 현재 표정의 1:1 크롭, 썸네일 클릭으로 표정 전환, 메인 클릭 시 원본(스탠딩) 확대
import type { CropValue } from '@/components/ui/CropEditor';
import type { OwnerSection } from '@/lib/ownerStore';

export interface TrpgFace {
  id: string;
  label?: string;            // 표정 이름 (선택 — 기본/웃음 등)
  imgId?: string;            // 원본 이미지 (IndexedDB — 인장 또는 스탠딩)
  crop?: CropValue;          // 1:1 썸네일 위치
  ph?: string;               // 데모 플레이스홀더
}

/** 능력치 막대 한 줄 — max를 비우면 캐릭터의 statMax(기본 100)를 쓴다 */
export interface TcStat { name: string; value: number; max?: number }
/** 게이지 한 줄 — 체력 HP 12 / 13 처럼 현재 / 최대 */
export interface TcGauge { name: string; abbr?: string; cur: number; max: number }
/** 능력치 칸 — 근력 STR 90 (절반·1/5은 자동 계산) */
export interface TcStatBox { name: string; abbr?: string; value: number }
/** 이름-값 칸 — 체구 +2, DB +1D6 처럼 */
export interface TcPair { label: string; value: string }
/** 기능 — 기본치(base)와 현재 값(value). 값이 기본치보다 오르면 굵게 보인다 */
export interface TcSkill { name: string; base: number; value: number }

/** 관계 한 칸 — kind가 'char'면 자관 캐릭터, 'oc'면 OC 캐릭터와 연동(눌러서 이동), 없으면 글로만 적은 관계 */
export interface TcRelation { id: string; kind?: 'char' | 'oc'; ref?: string; name?: string; label?: string; note?: string; thumb?: string }
/** 탭 — auto가 켜진 탭에는 관계 목록이 나온다 */
export interface TcTab { id: string; name: string; auto?: boolean; sections: OwnerSection[] }

export interface TrpgChar {
  id: string;
  name: string;              // 이름 (필수)
  scenario: string;          // 다녀온 시나리오
  rule: string;              // 룰 (CoC 7th 등)
  role: string;              // 역할 — PL · GMPC · HO1 등
  desc: string;              // 간단한 설명 (리치 에디터 HTML — 격리 렌더) — 예전 형식. 새로 쓸 때는 탭 내용을 쓴다
  en?: string;               // 영문 이름
  intro?: string;            // 한 줄 소개 (이름 아래 굵게)
  color?: string;            // 대표색 — 게시글 안의 강조 색(능력치 칸·게이지·제목 바·탭 막대 등)
  sd?: string;               // SD 캐릭터 이미지 — 스탠딩 위에 작게 겹쳐 보인다
  sdSize?: number;           // SD 크기 (스탠딩 폭에 대한 %, 기본 24)
  gauges?: TcGauge[];        // 정보 탭 — 체력·마력·이성·행운 같은 게이지
  statBoxes?: TcStatBox[];   // 정보 탭 — 근력·민첩성 … 능력치 칸
  extras?: TcPair[];         // 정보 탭 — 체구·DB 같은 이름-값 칸
  skills?: TcSkill[];        // 기능 탭 — 기능치 목록
  nick?: string;             // 한문 표기(별명) — 이름 아래 「한문 | 영문」 로 나온다
  statMax?: number;          // 능력치 막대의 기본 최대치 (기본 100)
  stats?: TcStat[];          // 능력치 막대
  relations?: TcRelation[];  // 관계 탭에 나오는 관계 목록
  tabs?: TcTab[];            // 탭 내용 (프로필 · 관계 · 비밀 …)
  // 이미지 방식 (v1.9): 단일 인장(표정마다 1:1 인장, 개별 크롭) /
  // 스탠딩 인장(표정 차분 — 모든 파일의 가로세로 크기 동일 강제, 썸네일 크롭 위치 공유)
  imgMode?: 'stamp' | 'standing';
  crop?: import('@/components/ui/CropEditor').CropValue; // 스탠딩 공유 썸네일 위치
  stdW?: number; stdH?: number; // 스탠딩 기준 크기 (업로드 검증용)
  faces: TrpgFace[];         // 첫 번째가 대표 인장
  ph: string;
}

/** 표정의 썸네일 크롭 — 스탠딩이면 공유 크롭, 단일 인장이면 개별 크롭 */
export const faceCrop = (c: TrpgChar, f?: TrpgFace) =>
  (c.imgMode === 'standing' ? c.crop : f?.crop) ?? f?.crop;

export const TCHAR_SEED: TrpgChar[] = [];
