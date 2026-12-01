'use client';
/**
 * TRPG 캐릭터가 OC에서 빌려 온 부분 — 능력치 막대 · 관계 목록 편집/보기.
 * 관계는 자관 캐릭터·OC 캐릭터와 연동(눌러서 그쪽 화면으로 이동)하거나, 연동 없이 글로만 적을 수 있다.
 */
import React from 'react';
import { useLocalList, newId } from '@/lib/postStore';
import { Character, CHAR_SEED } from '@/lib/charStore';
import { useOc, OcChar } from '@/lib/ocStore';
import type { TcRelation, TcStat } from '@/lib/tcharStore';
import { Fld, ImageField, RelCard, RelGroup, Thumb, move, patchAt, removeAt } from '@/components/owner/shared';
import { KInput, KStep } from '@/components/ui/Kit';

type Kind = 'char' | 'oc' | undefined;

const ocThumb = (c: OcChar) => c.thumb || c.versions[0]?.image || '';
const charThumb = (c: Character) => c.thumbId || c.arts?.[0] || '';
const charHref = (c: Character) => `/chars/${encodeURIComponent(c.slug || c.id)}`;

/** 연동할 수 있는 캐릭터들 — 자관 캐릭터 + OC 캐릭터 */
export function useLinkTargets(): { chars: Character[]; ocs: OcChar[] } {
  const [chars] = useLocalList<Character>('ohome.chars.v1', CHAR_SEED);
  const [oc] = useOc();
  return { chars, ocs: oc.chars };
}

/* ---------- 보기 ---------- */

export function TcRelationsView({ relations }: { relations: TcRelation[] }) {
  const { chars, ocs } = useLinkTargets();
  if (!relations.length) return null;
  return (
    <div className="rel">
      <RelGroup title="Relations" count={relations.length}>
        {relations.map(r => {
          if (r.kind === 'char') {
            const c = chars.find(x => x.id === r.ref);
            if (c) return <RelCard key={r.id} href={charHref(c)} name={c.name} sub={r.note || c.sub} thumb={r.thumb || charThumb(c)} label={r.label} />;
          }
          if (r.kind === 'oc') {
            const o = ocs.find(x => x.id === r.ref);
            if (o) return <RelCard key={r.id} href={`/oc/${encodeURIComponent(o.id)}`} name={o.name} sub={r.note || o.en} thumb={r.thumb || ocThumb(o)} label={r.label} />;
          }
          return <RelCard key={r.id} name={r.name || r.ref || ''} sub={r.note} thumb={r.thumb} label={r.label} />;
        })}
      </RelGroup>
    </div>
  );
}

/* ---------- 편집 ---------- */

export function TcStatsEditor({ stats, statMax, onStats, onMax }: {
  stats: TcStat[]; statMax: number; onStats: (fn: (s: TcStat[]) => TcStat[]) => void; onMax: (v: number) => void;
}) {
  return (
    <div className="ed-card">
      <div className="ed-card-h"><b>능력치 막대</b><span>항목을 모두 지우면 막대가 숨겨져요</span></div>
      <div className="cx-row">
        <span className="cx-lb oc-fl">기본 최대치</span>
        <KStep value={statMax} min={1} max={9999} step={statMax >= 100 ? 10 : 1} onChange={onMax} />
        <span className="cx-lb">막대가 가득 차는 값 (예: 10단계면 10, CoC는 99)</span>
      </div>
      {stats.map((s, i) => (
        <div className="cx-row" key={i}>
          <KInput placeholder="항목 이름 (예: STR, 정신력)" value={s.name} onChange={e => { const x = e.target.value; onStats(ss => patchAt(ss, i, { name: x })); }} />
          <span className="cx-lb">값</span>
          <KStep value={s.value} min={0} max={s.max ?? statMax} step={1} onChange={x => onStats(ss => patchAt(ss, i, { value: x }))} />
          <span className="cx-lb">최대(0=기본)</span>
          <KStep value={s.max ?? 0} min={0} max={9999} step={1} onChange={x => onStats(ss => patchAt(ss, i, { max: x > 0 ? x : undefined }))} />
          <button type="button" className="btn btn-ghost cx-mini" onClick={() => onStats(ss => removeAt(ss, i))}>삭제</button>
        </div>
      ))}
      <div><button type="button" className="btn btn-ghost cx-mini"
        onClick={() => onStats(ss => [...ss, { name: '', value: Math.round(statMax / 2) }])}>＋ 능력치 추가</button></div>
    </div>
  );
}

/** 관계 탭 안의 관계 목록 편집 — 자관 연동 · OC 연동 · 글로만 */
export function TcRelationsEditor({ relations, edit }: {
  relations: TcRelation[]; edit: (fn: (r: TcRelation[]) => TcRelation[]) => void;
}) {
  const { chars, ocs } = useLinkTargets();
  const setRel = (ri: number, fn: (r: TcRelation) => Partial<TcRelation>) =>
    edit(rs => rs.map((x, k) => (k === ri ? { ...x, ...fn(x) } : x)));
  const KINDS: { key: Kind; label: string }[] = [
    { key: 'char', label: '자관 연동' },
    { key: 'oc', label: 'OC 연동' },
    { key: undefined, label: '글로만 적기' },
  ];

  return (
    <div className="ed-card">
      <div className="ed-card-h"><b>관계 목록</b><span>자관·OC 캐릭터와 연동하거나, 연동 없이 글로만 적을 수 있어요</span></div>
      {relations.map((r, ri) => (
        <div className="ed-rel" key={r.id}>
          <div className="cx-row">
            <b className="pr-ed-n">{ri + 1}</b>
            <div className="mini-seg">
              {KINDS.map(k => (
                <button key={k.label} type="button" className={r.kind === k.key ? 'on' : ''}
                  onClick={() => setRel(ri, () => ({ kind: k.key, ref: undefined }))}>{k.label}</button>
              ))}
            </div>
            <span style={{ flex: 1 }} />
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(rs => move(rs, ri, -1))}>▲</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(rs => move(rs, ri, 1))}>▼</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(rs => removeAt(rs, ri))}>빼기</button>
          </div>

          {r.kind === 'char' && (
            <div className="pr-pick">
              {chars.length === 0 && <span className="cx-lb">등록된 자관 캐릭터가 없어요</span>}
              {chars.map(c => (
                <button key={c.id} type="button" className={`pr-chip${r.ref === c.id ? ' on' : ''}`} onClick={() => setRel(ri, () => ({ ref: c.id }))}>
                  <Thumb src={charThumb(c)} /><span>{c.name || c.id}</span>
                </button>
              ))}
            </div>
          )}
          {r.kind === 'oc' && (
            <div className="pr-pick">
              {ocs.length === 0 && <span className="cx-lb">등록된 OC 캐릭터가 없어요</span>}
              {ocs.map(c => (
                <button key={c.id} type="button" className={`pr-chip${r.ref === c.id ? ' on' : ''}`} onClick={() => setRel(ri, () => ({ ref: c.id }))}>
                  <Thumb src={ocThumb(c)} /><span>{c.name || c.id}</span>
                </button>
              ))}
            </div>
          )}

          <div className="ed-grid">
            <Fld label="관계 이름 (카드 위 라벨)">
              <KInput placeholder="예: 동료, 라이벌" value={r.label ?? ''} onChange={e => { const x = e.target.value; setRel(ri, () => ({ label: x })); }} />
            </Fld>
            <Fld label="한 줄 설명 (카드 아래)">
              <KInput placeholder="(선택)" value={r.note ?? ''} onChange={e => { const x = e.target.value; setRel(ri, () => ({ note: x })); }} />
            </Fld>
            {r.kind === undefined && (
              <Fld label="이름" wide>
                <KInput placeholder="글로만 적을 때 카드에 나오는 이름" value={r.name ?? ''} onChange={e => { const x = e.target.value; setRel(ri, () => ({ name: x })); }} />
              </Fld>
            )}
          </div>
          <ImageField label={r.kind ? '이미지 (비우면 그 캐릭터 이미지)' : '이미지 (선택)'} value={r.thumb} onChange={x => setRel(ri, () => ({ thumb: x }))} />
        </div>
      ))}
      <div className="cx-row">
        <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(rs => [...rs, { id: `rel-${newId()}`, kind: 'char' }])}>＋ 자관 연동</button>
        <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(rs => [...rs, { id: `rel-${newId()}`, kind: 'oc' }])}>＋ OC 연동</button>
        <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(rs => [...rs, { id: `rel-${newId()}`, name: '' }])}>＋ 글로만 추가</button>
      </div>
    </div>
  );
}
