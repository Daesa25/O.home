'use client';
/**
 * OC(오리지널 캐릭터) 페이지 저장소 — 모든 캐릭터·버전·탭이 **설정 한 칸**(ohome.oc.v1)에 들어간다.
 * 인트로·오너와 같은 방식이라 DB 구조를 건드리지 않는다. 이미지는 blobStore 참조만 저장한다.
 */
import { useCallback, useEffect, useState } from 'react';
import { getRawSetting, onSettingChange, setSetting } from './settingStore';
import type { OwnerSection } from './ownerStore';

export const OC_KEY = 'ohome.oc.v1';

/** max를 비우면 캐릭터의 statMax(기본 100)를 쓴다 */
export interface OcStat { name: string; value: number; max?: number }
export interface OcBadge { image?: string; title?: string; sub?: string }
/** 관계 탭에 직접 적는 관계 — oc가 있으면 OC 목록의 캐릭터와 연결(눌러서 이동), 없으면 글로만 */
export interface OcRelation { id: string; oc?: string; name?: string; label?: string; note?: string; thumb?: string }
export interface OcTab { id: string; name: string; auto?: boolean; sections: OwnerSection[] }
/** 스탠딩 버전(기본·AU·성장·의상…) — 적은 항목만 캐릭터 기본 내용을 덮어쓴다 */
export interface OcVersion {
  id: string;
  label: string;
  image?: string;
  color?: string;
  tag?: string;
  subtitle?: string;
  desc?: string;
  /** 있으면 이 버전에서만 이 탭들을 쓴다 */
  tabs?: OcTab[];
}
export interface OcChar {
  id: string;
  name: string;
  en?: string;
  tag?: string;
  subtitle?: string;
  desc?: string;
  /** 목록 카드 이미지 — 비우면 첫 스탠딩 */
  thumb?: string;
  /** 스탠딩 최대 높이(px) — 비우면 자동 */
  standingSize?: number;
  color?: string;
  faction?: string;
  badge: OcBadge;
  /** 능력치 막대의 기본 최대치 (기본 100) — 항목마다 따로 정할 수도 있다 */
  statMax: number;
  stats: OcStat[];
  /** 관계 탭에 직접 적은 관계들 */
  relations: OcRelation[];
  /** 관계 탭에 「이 캐릭터가 들어간 페어」를 자동으로 보여줄지 */
  autoPairs: boolean;
  /** 관계 탭에 「같은 진영 캐릭터」를 자동으로 보여줄지 */
  autoFaction: boolean;
  /** 스탠딩의 흰 배경을 없애서 화면에 자연스럽게 얹기 (투명 PNG는 영향 없음) */
  blendWhite: boolean;
  versions: OcVersion[];
  tabs: OcTab[];
}
export interface OcDoc {
  /** 목록 카드를 흑백으로 두고 마우스를 올리면 컬러로 */
  grayscale: boolean;
  /** 스탠딩을 뒤에 크게 옅게 한 번 더 깔기 */
  bgStanding: boolean;
  /** 뒤 스탠딩 진하기 0~100(%) */
  bgOpacity: number;
  chars: OcChar[];
}

const sec = (id: string, title: string, en: string, extra: Partial<OwnerSection> = {}): OwnerSection =>
  ({ id, title, en, rows: [], text: '', images: [], ...extra });

function defaultChar(id: string, name: string, en: string, no: string): OcChar {
  return {
    id, name, en, tag: no, subtitle: '한 줄 소개가 들어갑니다', desc: '짧은 설명이 들어갑니다.',
    color: '', faction: '진영 A', badge: { image: '', title: '진영 A', sub: '진영 설명' },
    statMax: 100, relations: [], autoPairs: true, autoFaction: true, blendWhite: true,
    stats: [
      { name: '근력', value: 60 }, { name: '민첩', value: 80 }, { name: '지능', value: 50 },
      { name: '매력', value: 70 }, { name: '운', value: 40 },
    ],
    versions: [{ id: `${id}-v0`, label: '기본', image: '' }],
    tabs: [
      {
        id: `${id}-t0`, name: '프로필',
        sections: [
          sec(`${id}-s0`, '기본 정보', 'INFORMATION', { rows: [['나이', '00세'], ['키', '000cm'], ['생일', '00월 00일'], ['좋아하는 것', '내용'], ['싫어하는 것', '내용']] }),
          sec(`${id}-s1`, '성격', 'CHARACTER', { text: '성격이 들어갑니다.' }),
          sec(`${id}-s2`, '배경', 'BACKGROUND', { text: '배경이 들어갑니다.' }),
        ],
      },
      { id: `${id}-t1`, name: '관계', auto: true, sections: [sec(`${id}-s3`, '', '', { text: '관계에 대한 추가 설명이 들어갑니다.' })] },
      { id: `${id}-t2`, name: '비밀설정', sections: [sec(`${id}-s4`, '비밀설정', 'SECRET', { text: '비밀설정이 들어갑니다.' })] },
      { id: `${id}-t3`, name: '갤러리', sections: [sec(`${id}-s5`, '', '', { columns: 3 })] },
    ],
  };
}

/** 처음 보이는 내용 (참고 사이트의 예시) — 관리자가 EDIT에서 바꾼다 */
export function defaultOc(): OcDoc {
  return {
    grayscale: true,
    bgStanding: true,
    bgOpacity: 12,
    chars: [
      defaultChar('char1', '캐릭터 이름', 'CHARACTER NAME', 'No.01'),
      defaultChar('char2', '캐릭터 이름 2', 'CHARACTER NAME 2', 'No.02'),
    ],
  };
}

const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d);
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

function normSections(v: unknown, pre: string): OwnerSection[] {
  if (!Array.isArray(v)) return [];
  return v.map((s: Partial<OwnerSection>, i) => ({
    id: str(s?.id, `${pre}-s${i}`),
    title: str(s?.title),
    en: str(s?.en),
    rows: Array.isArray(s?.rows) ? s.rows.map(r => [str(r?.[0]), str(r?.[1])] as [string, string]) : [],
    text: str(s?.text),
    images: Array.isArray(s?.images) ? s.images.filter((x): x is string => typeof x === 'string') : [],
    columns: typeof s?.columns === 'number' ? s.columns : undefined,
  }));
}
function normTabs(v: unknown, pre: string): OcTab[] {
  if (!Array.isArray(v)) return [];
  return v.map((t: Partial<OcTab>, i) => ({
    id: str(t?.id, `${pre}-t${i}`), name: str(t?.name), auto: !!t?.auto, sections: normSections(t?.sections, `${pre}-t${i}`),
  }));
}

/** 저장된 값이 일부 비어 있거나 옛 모양이어도 화면이 깨지지 않게 채운다 */
function normalize(raw: unknown): OcDoc {
  const d = defaultOc();
  if (!raw || typeof raw !== 'object') return d;
  const p = raw as Partial<OcDoc>;
  return {
    grayscale: p.grayscale !== false,
    bgStanding: p.bgStanding !== false,
    bgOpacity: Math.min(100, Math.max(0, num(p.bgOpacity, 12))),
    chars: Array.isArray(p.chars)
      ? p.chars.map((c: Partial<OcChar>, i) => {
        const id = str(c?.id, `char${i + 1}`);
        return {
          id,
          name: str(c?.name),
          en: str(c?.en),
          tag: str(c?.tag),
          subtitle: str(c?.subtitle),
          desc: str(c?.desc),
          thumb: str(c?.thumb),
          standingSize: typeof c?.standingSize === 'number' && c.standingSize > 0 ? c.standingSize : undefined,
          color: str(c?.color),
          faction: str(c?.faction),
          badge: { image: str(c?.badge?.image), title: str(c?.badge?.title), sub: str(c?.badge?.sub) },
          statMax: num(c?.statMax, 100) > 0 ? num(c?.statMax, 100) : 100,
          relations: Array.isArray(c?.relations)
            ? c.relations.map((r, ri) => ({
              id: str(r?.id, `${id}-r${ri}`), oc: str(r?.oc) || undefined, name: str(r?.name), label: str(r?.label),
              note: str(r?.note), thumb: str(r?.thumb),
            }))
            : [],
          autoPairs: c?.autoPairs !== false,
          autoFaction: c?.autoFaction !== false,
          blendWhite: c?.blendWhite !== false,
          stats: Array.isArray(c?.stats)
            ? c.stats.map(s => ({
              name: str(s?.name),
              value: Math.max(0, num(s?.value, 0)),
              max: typeof s?.max === 'number' && s.max > 0 ? s.max : undefined,
            }))
            : [],
          versions: Array.isArray(c?.versions) && c.versions.length
            ? c.versions.map((v: Partial<OcVersion>, vi) => ({
              id: str(v?.id, `${id}-v${vi}`),
              label: str(v?.label),
              image: str(v?.image),
              color: str(v?.color),
              tag: str(v?.tag),
              subtitle: str(v?.subtitle),
              desc: str(v?.desc),
              tabs: Array.isArray(v?.tabs) ? normTabs(v.tabs, `${id}-v${vi}`) : undefined,
            }))
            : [{ id: `${id}-v0`, label: '기본', image: '' }],
          tabs: normTabs(c?.tabs, id),
        };
      })
      : d.chars,
  };
}

export function useOc(): [OcDoc, (next: OcDoc) => void, boolean] {
  const [doc, setDoc] = useState<OcDoc>(() => defaultOc());
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const read = () => {
      try {
        const raw = getRawSetting(OC_KEY);
        setDoc(raw ? normalize(JSON.parse(raw)) : defaultOc());
      } catch { setDoc(defaultOc()); }
    };
    read();
    setLoaded(true);
    return onSettingChange(k => { if (k === OC_KEY) read(); });
  }, []);

  const save = useCallback((next: OcDoc) => {
    setDoc(next);
    try { setSetting(OC_KEY, next); } catch { /* 무시 */ }
  }, []);

  return [doc, save, loaded];
}

/** 새 캐릭터 한 명 — 편집 화면의 「캐릭터 추가」가 쓴다 */
export function blankChar(id: string, no: number): OcChar {
  return {
    id, name: '', en: '', tag: `No.${String(no).padStart(2, '0')}`, subtitle: '', desc: '', thumb: '', color: '', faction: '',
    badge: { image: '', title: '', sub: '' }, statMax: 100, stats: [], relations: [], autoPairs: true, autoFaction: true, blendWhite: true,
    versions: [{ id: `${id}-v0`, label: '기본', image: '' }],
    tabs: [{ id: `${id}-t0`, name: '프로필', sections: [] }],
  };
}
