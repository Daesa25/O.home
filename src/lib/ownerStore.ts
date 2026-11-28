'use client';
/**
 * 오너(Owner) 페이지 저장소 — 프로필 카드·링크 버튼·배너·탭 내용이 **설정 한 칸**에 들어간다.
 *
 * 인트로(introStore)와 같은 방식이다: 글 테이블이 아니라 설정(ohome.owner.v1)에 담기 때문에
 * DB 구조를 건드리지 않고(SQL 재실행 불필요), 다른 설정처럼 서버에 동기화·백업된다.
 * 이미지는 blobStore.putBlob이 돌려준 참조(서버 모드: 공개 URL)만 저장한다.
 */
import { useCallback, useEffect, useState } from 'react';
import { getRawSetting, onSettingChange, setSetting } from './settingStore';

export const OWNER_KEY = 'ohome.owner.v1';

export interface OwnerLink { name: string; url: string }
export interface OwnerBanner { name: string; image?: string; link?: string }
export interface OwnerBannerGroup { id: string; name: string; items: OwnerBanner[] }
export interface OwnerSection {
  id: string;
  title: string;
  /** 제목 옆 작은 영문 (예: PROFILE) */
  en?: string;
  /** 항목/내용 표 — [이름, 내용] */
  rows: [string, string][];
  text?: string;
  /** 이미지 참조들 */
  images: string[];
  /** 이미지를 한 줄에 몇 장씩 */
  columns?: number;
}
export interface OwnerTab { id: string; name: string; sections: OwnerSection[] }
export interface OwnerProfile {
  image?: string;
  shape: 'circle' | 'square';
  name: string;
  en?: string;
  intro: string;
  links: OwnerLink[];
}
export interface OwnerDoc {
  profile: OwnerProfile;
  tabs: OwnerTab[];
  banner: { columns: number; groups: OwnerBannerGroup[] };
}

/** 처음 보이는 내용 (참고 사이트의 예시 내용) — 관리자가 EDIT에서 바꾼다 */
export function defaultOwner(): OwnerDoc {
  return {
    profile: {
      image: '',
      shape: 'circle',
      name: '오너 닉네임',
      en: 'OWNER',
      intro: '간단한 자기소개가 들어갑니다.\n줄바꿈은 이렇게.',
      links: [
        { name: 'X (Twitter)', url: 'https://x.com/' },
        { name: 'Postype', url: 'https://www.postype.com/' },
      ],
    },
    tabs: [
      {
        id: 'about',
        name: 'About',
        sections: [
          {
            id: 'about-profile', title: '오너 정보', en: 'PROFILE',
            rows: [
              ['활동명', '오너 닉네임'],
              ['성인 여부', '성인'],
              ['주 활동', '그림, 글'],
              ['연락', 'DM 편하게 주세요'],
            ],
            images: [],
          },
          { id: 'about-like', title: '좋아하는 것', en: 'LIKE', rows: [], text: '좋아하는 것들이 들어갑니다.', images: [] },
          { id: 'about-notice', title: '주의사항', en: 'NOTICE', rows: [], text: '지뢰, 부탁드리는 점 등이 들어갑니다.', images: [] },
        ],
      },
    ],
    banner: {
      columns: 2,
      groups: [
        { id: 'bn-friends', name: 'Friends', items: [{ name: '친구 홈페이지 1' }, { name: '친구 홈페이지 2' }] },
        { id: 'bn-site', name: 'Site', items: [{ name: '사이트 이름' }] },
      ],
    },
  };
}

const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d);

/** 저장된 값이 일부 비어 있거나 옛 모양이어도 화면이 깨지지 않게 채운다 */
function normalize(raw: unknown): OwnerDoc {
  const d = defaultOwner();
  if (!raw || typeof raw !== 'object') return d;
  const p = raw as Partial<OwnerDoc>;
  const pr = (p.profile ?? {}) as Partial<OwnerProfile>;
  const bn = (p.banner ?? {}) as Partial<OwnerDoc['banner']>;
  return {
    profile: {
      image: str(pr.image),
      shape: pr.shape === 'square' ? 'square' : 'circle',
      name: str(pr.name, d.profile.name),
      en: str(pr.en),
      intro: str(pr.intro),
      // 저장된 배열이 비어 있으면 「링크를 다 지운 것」이므로 기본값으로 되돌리지 않는다
      links: Array.isArray(pr.links)
        ? pr.links.map(l => ({ name: str(l?.name), url: str(l?.url) }))
        : d.profile.links,
    },
    tabs: Array.isArray(p.tabs)
      ? p.tabs.map((t, ti) => ({
        id: str(t?.id, `tab-${ti}`),
        name: str(t?.name),
        sections: Array.isArray(t?.sections)
          ? t.sections.map((s, si) => ({
            id: str(s?.id, `sec-${ti}-${si}`),
            title: str(s?.title),
            en: str(s?.en),
            rows: Array.isArray(s?.rows)
              ? s.rows.map(r => [str(r?.[0]), str(r?.[1])] as [string, string])
              : [],
            text: str(s?.text),
            images: Array.isArray(s?.images) ? s.images.filter((x): x is string => typeof x === 'string') : [],
            columns: typeof s?.columns === 'number' ? s.columns : undefined,
          }))
          : [],
      }))
      : d.tabs,
    banner: {
      columns: typeof bn.columns === 'number' && bn.columns > 0 ? Math.min(bn.columns, 6) : 2,
      groups: Array.isArray(bn.groups)
        ? bn.groups.map((g, gi) => ({
          id: str(g?.id, `bn-${gi}`),
          name: str(g?.name),
          items: Array.isArray(g?.items)
            ? g.items.map(it => ({ name: str(it?.name), image: str(it?.image), link: str(it?.link) }))
            : [],
        }))
        : d.banner.groups,
    },
  };
}

export function useOwner(): [OwnerDoc, (next: OwnerDoc) => void, boolean] {
  const [doc, setDoc] = useState<OwnerDoc>(() => defaultOwner());
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const read = () => {
      try {
        const raw = getRawSetting(OWNER_KEY);
        setDoc(raw ? normalize(JSON.parse(raw)) : defaultOwner());
      } catch { setDoc(defaultOwner()); }
    };
    read();
    setLoaded(true);
    // 다른 화면(복원·서버 동기화)에서 값이 바뀌어도 따라간다
    return onSettingChange(k => { if (k === OWNER_KEY) read(); });
  }, []);

  const save = useCallback((next: OwnerDoc) => {
    setDoc(next);
    try { setSetting(OWNER_KEY, next); } catch { /* 무시 */ }
  }, []);

  return [doc, save, loaded];
}
