'use client';
/**
 * Pair(페어) 페이지 저장소 — 페어·스탠딩 버전·타임라인·로그가 **설정 한 칸**(ohome.pair.v1)에 들어간다.
 * 멤버는 OC 목록의 캐릭터(id로 연결) 또는 직접 적은 외부 캐릭터이고, 최대 4명까지 쓴다.
 */
import { useCallback, useEffect, useState } from 'react';
import { getRawSetting, onSettingChange, setSetting } from './settingStore';
import type { OwnerSection } from './ownerStore';

export const PAIR_KEY = 'ohome.pair.v1';

export interface PairMember { oc?: string; name?: string; en?: string; thumb?: string; link?: string }
export interface PairStanding { id: string; label: string; image?: string; size?: number; script?: string; color?: string }
export interface PairEvent { date: string; title: string; text: string; size: 1 | 2 | 3 }
export interface PairTimeline { id: string; name: string; desc?: string; events: PairEvent[] }
export interface PairSpeaker { name: string; image?: string; side?: 'left' | 'right' }
export interface PairLog {
  id: string; title: string; date: string; system: string; gm: string; players: string;
  desc: string; link: string;
  /** 붙여넣은 로그 글 — 「이름: 대사」 / 「# 장면」 / 「> 시스템」 / 그 외는 지문 */
  raw: string;
  speakers: PairSpeaker[];
}
export type PairTabKind = 'sections' | 'timeline' | 'logs';
export interface PairTab {
  id: string; name: string; kind: PairTabKind;
  sections: OwnerSection[]; timelines: PairTimeline[]; logs: PairLog[];
}
export interface Pair {
  id: string;
  name: string;
  en?: string;
  thumb?: string;
  relation?: string;
  color?: string;
  members: PairMember[];
  /** 양쪽 클로즈업 이미지 (멤버 순서) — 비우면 그 멤버의 목록 이미지 */
  portraits: string[];
  standingSize?: number;
  standings: PairStanding[];
  /** 배경의 큰 필기체 글자 — 비우면 영문 이름 */
  script?: string;
  desc?: string;
  stamp: { title?: string; text?: string };
  date: { big?: string; sub?: string; small?: string };
  tabs: PairTab[];
}
export interface PairDoc { coverTab: string; pairs: Pair[] }

const ev = (date: string, title: string, text: string, size: 1 | 2 | 3): PairEvent => ({ date, title, text, size });

export function defaultPair(): PairDoc {
  return {
    coverTab: 'Cover',
    pairs: [
      {
        id: 'pair1', name: '페어 이름', en: 'Pair Name', thumb: '', relation: '연인', color: '',
        members: [{ oc: 'char1' }, { oc: 'char2' }],
        portraits: ['', ''],
        standings: [{ id: 'pair1-st0', label: '기본', image: '' }],
        script: '', desc: '페어 한 줄 소개가 들어갑니다.',
        stamp: { title: 'Pair Name', text: 'thank you\nfor visiting' },
        date: { big: '01', sub: 'January', small: '2026.01' },
        tabs: [
          {
            id: 'pair1-t0', name: '타임라인', kind: 'timeline', sections: [], logs: [],
            timelines: [
              {
                id: 'pair1-tl0', name: '본편',
                events: [
                  ev('2018.03', '첫 만남', '둘이 처음 만난 날의 이야기가 들어갑니다.', 3),
                  ev('2018.09', '사건 이름', '설명이 들어갑니다.', 1),
                  ev('2019.12', '사건 이름', '설명이 들어갑니다.', 2),
                  ev('2021.02', '고백', '설명이 들어갑니다.', 3),
                ],
              },
              {
                id: 'pair1-tl1', name: 'AU · 학원', desc: '학원 AU 에서의 타임라인',
                events: [ev('1학년 봄', '입학식', '설명이 들어갑니다.', 2), ev('졸업', '졸업식', '설명이 들어갑니다.', 2)],
              },
            ],
          },
          {
            id: 'pair1-t1', name: '로그', kind: 'logs', sections: [], timelines: [],
            logs: [
              {
                id: 'pair1-lg0', title: '시나리오 이름', date: '2026.10.01', system: 'CoC 7th', gm: 'KP 이름',
                players: '캐릭터 이름 (PL1), 캐릭터 이름 2 (PL2)', desc: '세션 한 줄 소개가 들어갑니다.', link: '',
                raw: '# 1장. 시작\n비가 내리는 오후, 두 사람은 낡은 저택 앞에 서 있다.\n캐릭터 이름: 여기가 맞아?\n캐릭터 이름 2: 주소는 확실해.\n캐릭터 이름 2: 들어가 보자.\n> 캐릭터 이름 듣기 판정 (1D100<=50) → 32 성공\nKP: 안쪽에서 희미한 발소리가 들립니다.',
                speakers: [{ name: '캐릭터 이름', image: '' }, { name: '캐릭터 이름 2', image: '', side: 'right' }],
              },
            ],
          },
          {
            id: 'pair1-t2', name: '갤러리', kind: 'sections', timelines: [], logs: [],
            sections: [{ id: 'pair1-s0', title: '', en: '', rows: [], text: '', images: [], columns: 3 }],
          },
        ],
      },
    ],
  };
}

const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d);
const sz = (v: unknown): 1 | 2 | 3 => (v === 1 || v === 3 ? v : 2);

function normalize(raw: unknown): PairDoc {
  const d = defaultPair();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<PairDoc>;
  return {
    coverTab: str(r.coverTab, 'Cover') || 'Cover',
    pairs: Array.isArray(r.pairs)
      ? r.pairs.map((p: Partial<Pair>, pi) => {
        const id = str(p?.id, `pair${pi + 1}`);
        return {
          id,
          name: str(p?.name), en: str(p?.en), thumb: str(p?.thumb), relation: str(p?.relation), color: str(p?.color),
          members: Array.isArray(p?.members)
            ? p.members.slice(0, 4).map(m => ({
              oc: str(m?.oc) || undefined, name: str(m?.name), en: str(m?.en), thumb: str(m?.thumb), link: str(m?.link),
            }))
            : [],
          portraits: Array.isArray(p?.portraits) ? p.portraits.map(x => str(x)) : [],
          standingSize: typeof p?.standingSize === 'number' && p.standingSize > 0 ? p.standingSize : undefined,
          standings: Array.isArray(p?.standings) && p.standings.length
            ? p.standings.map((s, si) => ({
              id: str(s?.id, `${id}-st${si}`), label: str(s?.label), image: str(s?.image),
              size: typeof s?.size === 'number' && s.size > 0 ? s.size : undefined,
              script: str(s?.script), color: str(s?.color),
            }))
            : [{ id: `${id}-st0`, label: '기본', image: '' }],
          script: str(p?.script), desc: str(p?.desc),
          stamp: { title: str(p?.stamp?.title), text: str(p?.stamp?.text) },
          date: { big: str(p?.date?.big), sub: str(p?.date?.sub), small: str(p?.date?.small) },
          tabs: Array.isArray(p?.tabs)
            ? p.tabs.map((t, ti) => {
              const tid = str(t?.id, `${id}-t${ti}`);
              const kind: PairTabKind = t?.kind === 'timeline' || t?.kind === 'logs' ? t.kind : 'sections';
              return {
                id: tid, name: str(t?.name), kind,
                sections: Array.isArray(t?.sections)
                  ? t.sections.map((s, si) => ({
                    id: str(s?.id, `${tid}-s${si}`), title: str(s?.title), en: str(s?.en),
                    rows: Array.isArray(s?.rows) ? s.rows.map(x => [str(x?.[0]), str(x?.[1])] as [string, string]) : [],
                    text: str(s?.text),
                    images: Array.isArray(s?.images) ? s.images.filter((x): x is string => typeof x === 'string') : [],
                    columns: typeof s?.columns === 'number' ? s.columns : undefined,
                  }))
                  : [],
                timelines: Array.isArray(t?.timelines)
                  ? t.timelines.map((tl, li) => ({
                    id: str(tl?.id, `${tid}-tl${li}`), name: str(tl?.name), desc: str(tl?.desc),
                    events: Array.isArray(tl?.events)
                      ? tl.events.map(e => ({ date: str(e?.date), title: str(e?.title), text: str(e?.text), size: sz(e?.size) }))
                      : [],
                  }))
                  : [],
                logs: Array.isArray(t?.logs)
                  ? t.logs.map((l, li) => ({
                    id: str(l?.id, `${tid}-lg${li}`), title: str(l?.title), date: str(l?.date), system: str(l?.system),
                    gm: str(l?.gm), players: str(l?.players), desc: str(l?.desc), link: str(l?.link), raw: str(l?.raw),
                    speakers: Array.isArray(l?.speakers)
                      ? l.speakers.map(s => ({ name: str(s?.name), image: str(s?.image), side: s?.side === 'right' ? 'right' as const : 'left' as const }))
                      : [],
                  }))
                  : [],
              };
            })
            : [],
        };
      })
      : d.pairs,
  };
}

export function usePair(): [PairDoc, (next: PairDoc) => void, boolean] {
  const [doc, setDoc] = useState<PairDoc>(() => defaultPair());
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const read = () => {
      try {
        const raw = getRawSetting(PAIR_KEY);
        setDoc(raw ? normalize(JSON.parse(raw)) : defaultPair());
      } catch { setDoc(defaultPair()); }
    };
    read();
    setLoaded(true);
    return onSettingChange(k => { if (k === PAIR_KEY) read(); });
  }, []);

  const save = useCallback((next: PairDoc) => {
    setDoc(next);
    try { setSetting(PAIR_KEY, next); } catch { /* 무시 */ }
  }, []);

  return [doc, save, loaded];
}

export function blankPair(id: string): Pair {
  return {
    id, name: '', en: '', thumb: '', relation: '', color: '', members: [], portraits: [],
    standings: [{ id: `${id}-st0`, label: '기본', image: '' }],
    script: '', desc: '', stamp: { title: '', text: '' }, date: { big: '', sub: '', small: '' },
    tabs: [],
  };
}
