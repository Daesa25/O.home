'use client';
/**
 * OC 페이지 — 참고 사이트(OC-homepage)의 Oc 화면을 O.home 구조로 옮긴 것.
 *
 *   /oc            : 캐릭터 카드 목록
 *   /oc?c=<id>     : 프로필 (스탠딩 + 버전 버튼 + 이름·능력치·탭 내용)
 *
 * 내용은 전부 설정 한 칸(ohome.oc.v1)에 저장되고, 관리자는 ✎ EDIT으로 이 자리에서 고친다.
 * 큰 제목·설명 문구는 다른 페이지와 똑같이 메뉴 관리 / 연필(✎)로 바꾼다.
 */
import React, { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import './oc.css';
import { useAuth } from '@/lib/auth';
import { useOc, defaultOc, blankChar, OcDoc, OcChar, OcVersion, OcTab, OcStat, OcRelation } from '@/lib/ocStore';
import { usePair } from '@/lib/pairStore';
import { newId } from '@/lib/postStore';
import {
  SectionsView, TabsEditor, ImageField, ColorField, Thumb, BgBox, Pic, NavLink, RelCard, Fld, EdTabs, SlugField,
  themeVars, move, patchAt, removeAt, uniqueId,
} from '@/components/owner/shared';
import { KInput, KTextarea, KStep } from '@/components/ui/Kit';
import { Lightbox } from '@/components/ui/Lightbox';
import { useConfirmDelete } from '@/components/ui/Modal';
import { PageTitle, EditableDesc } from '@/components/ui/PageText';
import { useToast } from '@/components/ui/Toast';

const thumbOf = (c: OcChar) => c.thumb || c.versions[0]?.image || '';

/* ---------- 보기: 목록 ---------- */

function OcList({ doc }: { doc: OcDoc }) {
  if (!doc.chars.length) return <p className="hint" style={{ textAlign: 'center', padding: '60px 0' }}>아직 캐릭터가 없습니다</p>;
  return (
    <div className={`panel oc-grid${doc.grayscale ? ' is-gray' : ''}`}>
      {doc.chars.map((c, i) => (
        <NavLink key={c.id} className="oc-card" href={`/oc/${encodeURIComponent(c.id)}`}>
          <span className="oc-card-img">
            {thumbOf(c) ? <Pic src={thumbOf(c)} alt={c.name} /> : <span className="oc-ph">NO IMAGE</span>}
          </span>
          <span className="oc-card-meta">
            <span className="oc-card-num">{c.tag || `No.${String(i + 1).padStart(2, '0')}`}</span>
            <strong className="oc-card-name">{c.name}</strong>
            <span className="oc-card-en">{c.en}</span>
          </span>
        </NavLink>
      ))}
    </div>
  );
}

/* ---------- 보기: 관계 자동 목록 (페어 + 같은 진영) ---------- */

function RelGroup({ title, children, count }: { title: string; children: React.ReactNode; count: number }) {
  return (
    <div className="rel-group">
      <p className="rel-group-title"><span>{title}</span><i>{count}</i></p>
      <div className="rel-row">{children}</div>
    </div>
  );
}

function Relations({ ch, chars }: { ch: OcChar; chars: OcChar[] }) {
  const [pairDoc] = usePair();
  const pairs = ch.autoPairs ? pairDoc.pairs.filter(p => p.members.some(m => m.oc === ch.id)) : [];
  const mates = ch.autoFaction && ch.faction ? chars.filter(o => o.id !== ch.id && o.faction === ch.faction) : [];
  const manual = ch.relations;
  if (!pairs.length && !mates.length && !manual.length) return null;
  return (
    <div className="rel">
      {manual.length > 0 && (
        <RelGroup title="Relations" count={manual.length}>
          {manual.map(r => {
            const oc = r.oc ? chars.find(o => o.id === r.oc) : undefined;
            return oc
              ? <RelCard key={r.id} href={`/oc/${encodeURIComponent(oc.id)}`} name={oc.name} sub={r.note || oc.en}
                thumb={r.thumb || thumbOf(oc)} label={r.label} />
              : <RelCard key={r.id} name={r.name || r.oc || ''} sub={r.note} thumb={r.thumb} label={r.label} />;
          })}
        </RelGroup>
      )}
      {pairs.length > 0 && (
        <RelGroup title="Pair" count={pairs.length}>
          {pairs.map(p => {
            const others = p.members.filter(m => m.oc !== ch.id).map(m => {
              const oc = m.oc ? chars.find(o => o.id === m.oc) : undefined;
              return oc ? { name: oc.name, thumb: thumbOf(oc) } : { name: m.name ?? '', thumb: m.thumb ?? '' };
            });
            return (
              <RelCard key={p.id} href={`/pair/${encodeURIComponent(p.id)}`}
                name={p.name || others.map(o => o.name).join(' · ')}
                sub={p.en || (others.length ? `with ${others.map(o => o.name).join(', ')}` : '')}
                thumb={p.thumb || others[0]?.thumb} label={p.relation} />
            );
          })}
        </RelGroup>
      )}
      {mates.length > 0 && (
        <RelGroup title={ch.faction ?? ''} count={mates.length}>
          {mates.map(o => (
            <RelCard key={o.id} href={`/oc/${encodeURIComponent(o.id)}`} name={o.name} sub={o.en} thumb={thumbOf(o)} label={o.tag} />
          ))}
        </RelGroup>
      )}
    </div>
  );
}

/* ---------- 보기: 프로필 ---------- */

function OcProfile({ ch, doc, onEdit }: { ch: OcChar; doc: OcDoc; onEdit?: () => void }) {
  const [vi, setVi] = useState(0);
  const [ti, setTi] = useState(0);
  const [lb, setLb] = useState<{ srcs: string[]; i: number } | null>(null);
  const v: OcVersion = ch.versions[vi] ?? ch.versions[0];
  // 버전에 적은 항목만 캐릭터 기본 내용을 덮어쓴다
  const m = {
    ...ch,
    tag: v.tag || ch.tag, subtitle: v.subtitle || ch.subtitle, desc: v.desc || ch.desc,
    color: v.color || ch.color, tabs: v.tabs ?? ch.tabs,
  };
  const tab: OcTab | undefined = m.tabs[ti] ?? m.tabs[0];
  const bd = ch.badge;

  return (
    <div className={`oc-pf cx-theme${ch.versions.length > 1 ? '' : ' no-var'}`}
      style={{ ...themeVars(m.color), '--stand-size': `${ch.standingSize ?? 780}px`, '--bg-op': doc.bgOpacity / 100 } as React.CSSProperties}>
      <div className="oc-topbar">
        <NavLink className="oc-back" href="/oc" title="목록으로">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </NavLink>
        {onEdit && <button type="button" className="oc-edit" onClick={onEdit}>✎ 이 캐릭터 수정</button>}
      </div>
      {doc.bgStanding && v.image && <BgBox key={`bg-${v.id}-${v.image}`} src={v.image} className="oc-bgstand" />}

      {ch.versions.length > 1 && (
        <ul className="oc-variants">
          {ch.versions.map((x, i) => (
            <li key={x.id} className={i === vi ? 'is-active' : ''}>
              <button type="button" className="oc-var" onClick={() => { setVi(i); setTi(0); }}>
                <span className="oc-var-dot" />
                <BgBox src={x.image} className="oc-var-thumb" />
                <span className="oc-var-label">{x.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <figure className={`oc-stand${ch.blendWhite ? ' is-blend' : ''}`}>
        {v.image
          ? <Pic key={`st-${v.id}-${v.image}`} src={v.image} alt={m.name} className="oc-stand-img" />
          : <div className="oc-stand-ph">STANDING IMAGE</div>}
      </figure>

      <div className="oc-panel" key={`pn-${v.id}`}>
        <header className="oc-head">
          <div className="oc-headtext">
            {m.tag && <p className="oc-tag">{m.tag}</p>}
            <h2 className="oc-name">{m.name}</h2>
            {m.en && <p className="oc-en">{m.en}</p>}
            {m.subtitle && <p className="oc-subtitle">{m.subtitle}</p>}
            {m.desc && <p className="oc-desc">{m.desc}</p>}
          </div>
          {(bd.image || bd.title) && (
            <div className="oc-badge">
              {bd.image && <Pic src={bd.image} alt={bd.title} className="oc-badge-img" />}
              {bd.title && <strong>{bd.title}</strong>}
              {bd.sub && <span>{bd.sub}</span>}
            </div>
          )}
        </header>

        {ch.stats.length > 0 && (
          <div className="oc-stats">
            {ch.stats.map((s, i) => {
              const max = s.max ?? ch.statMax ?? 100;
              const pct = Math.min(100, Math.max(0, (s.value / max) * 100));
              return (
                <div className="oc-stat" key={i} title={`${s.value} / ${max}`}>
                  <span className="oc-stat-name">{s.name}</span>
                  <span className="oc-stat-bar"><i style={{ '--w': `${pct}%`, animationDelay: `${0.3 + i * 0.05}s` } as React.CSSProperties} /></span>
                  <span className="oc-stat-val">{s.value}</span>
                </div>
              );
            })}
          </div>
        )}

        {m.tabs.length > 1 && (
          <nav className="oc-tabs">
            {m.tabs.map((t, i) => (
              <button key={t.id} type="button" className={`oc-tab${t === tab ? ' is-active' : ''}`} onClick={() => setTi(i)}>{t.name}</button>
            ))}
          </nav>
        )}

        <div className="oc-body" key={`${v.id}-${tab?.id}`}>
          {tab?.auto && <Relations ch={ch} chars={doc.chars} />}
          {tab && <SectionsView sections={tab.sections} onOpen={(srcs, i) => setLb({ srcs, i })} />}
        </div>
      </div>

      {lb && <Lightbox srcs={lb.srcs} index={lb.i} onClose={() => setLb(null)} />}
    </div>
  );
}

/* ---------- 편집 ---------- */

type Edit = (fn: (d: OcDoc) => OcDoc) => void;
type SetChar = (fn: (c: OcChar) => Partial<OcChar>) => void;
type Sub = 'basic' | 'look' | 'stats' | 'ver' | 'tabs';
const SUBS: { key: Sub; label: string }[] = [
  { key: 'basic', label: '기본 정보' },
  { key: 'look', label: '이미지 · 색' },
  { key: 'stats', label: '능력치' },
  { key: 'ver', label: '스탠딩 버전' },
  { key: 'tabs', label: '탭 내용 · 관계' },
];

/** 관계 탭 안에서 고치는 「직접 적는 관계 목록」 — OC 캐릭터를 연결하거나 글로만 적는다 */
function RelationsEditor({ ch, chars, setChar }: { ch: OcChar; chars: OcChar[]; setChar: SetChar }) {
  const others = chars.filter(c => c.id !== ch.id);
  const setRel = (ri: number, fn: (r: OcRelation) => Partial<OcRelation>) =>
    setChar(c => ({ relations: c.relations.map((x, k) => (k === ri ? { ...x, ...fn(x) } : x)) }));
  return (
    <div className="ed-card">
      <div className="ed-card-h"><b>관계 목록</b><span>OC에서 만든 캐릭터를 연결하거나, 글로만 적을 수 있어요</span></div>
      {ch.relations.map((r, ri) => {
        const linked = r.oc !== undefined;
        return (
          <div className="ed-rel" key={r.id}>
            <div className="cx-row">
              <b className="pr-ed-n">{ri + 1}</b>
              <div className="pr-pick">
                {others.map(c => (
                  <button key={c.id} type="button" className={`pr-chip${r.oc === c.id ? ' on' : ''}`} onClick={() => setRel(ri, () => ({ oc: c.id }))}>
                    <Thumb src={thumbOf(c)} /><span>{c.name || c.id}</span>
                  </button>
                ))}
                <button type="button" className={`pr-chip pr-chip--text${!linked ? ' on' : ''}`} onClick={() => setRel(ri, () => ({ oc: undefined }))}>글로만 적기</button>
              </div>
              <button type="button" className="btn btn-ghost cx-mini" onClick={() => setChar(c => ({ relations: move(c.relations, ri, -1) }))}>▲</button>
              <button type="button" className="btn btn-ghost cx-mini" onClick={() => setChar(c => ({ relations: move(c.relations, ri, 1) }))}>▼</button>
              <button type="button" className="btn btn-ghost cx-mini" onClick={() => setChar(c => ({ relations: removeAt(c.relations, ri) }))}>빼기</button>
            </div>
            <div className="ed-grid">
              <Fld label="관계 이름 (카드 위 라벨)">
                <KInput placeholder="예: 라이벌, 소꿉친구" value={r.label ?? ''} onChange={e => { const x = e.target.value; setRel(ri, () => ({ label: x })); }} />
              </Fld>
              <Fld label="한 줄 설명 (카드 아래)">
                <KInput placeholder="(선택)" value={r.note ?? ''} onChange={e => { const x = e.target.value; setRel(ri, () => ({ note: x })); }} />
              </Fld>
              {!linked && (
                <Fld label="이름" wide>
                  <KInput placeholder="글로만 적을 때 카드에 나오는 이름" value={r.name ?? ''} onChange={e => { const x = e.target.value; setRel(ri, () => ({ name: x })); }} />
                </Fld>
              )}
            </div>
            <ImageField label={linked ? '이미지 (비우면 그 캐릭터 이미지)' : '이미지 (선택)'} value={r.thumb} onChange={x => setRel(ri, () => ({ thumb: x }))} />
          </div>
        );
      })}
      <div className="cx-row">
        {others.length > 0 && (
          <button type="button" className="btn btn-ghost cx-mini"
            onClick={() => setChar(c => ({ relations: [...c.relations, { id: `rel-${newId()}`, oc: others[0].id }] }))}>＋ OC에서 고르기</button>
        )}
        <button type="button" className="btn btn-ghost cx-mini"
          onClick={() => setChar(c => ({ relations: [...c.relations, { id: `rel-${newId()}`, name: '' }] }))}>＋ 글로만 추가</button>
      </div>
      <div className="cx-row">
        <label className="cx-chk"><input type="checkbox" checked={ch.autoPairs} onChange={e => { const v = e.target.checked; setChar(() => ({ autoPairs: v })); }} />이 캐릭터가 들어간 페어를 자동으로 보여주기</label>
        <label className="cx-chk"><input type="checkbox" checked={ch.autoFaction} onChange={e => { const v = e.target.checked; setChar(() => ({ autoFaction: v })); }} />같은 진영 캐릭터를 자동으로 보여주기</label>
      </div>
    </div>
  );
}

function VersionEditor({ ch, setChar }: { ch: OcChar; setChar: SetChar }) {
  const del = useConfirmDelete();
  const [sel, setSel] = useState(0);
  const vi = Math.min(sel, ch.versions.length - 1);
  const v = ch.versions[vi];
  const setVer = (fn: (v: OcVersion) => Partial<OcVersion>) =>
    setChar(c => ({ versions: c.versions.map((x, k) => (k === vi ? { ...x, ...fn(x) } : x)) }));
  return (
    <div className="ed-body">
      <p className="hint" style={{ margin: 0 }}>버전이 2개 이상이면 프로필 왼쪽에 바꿔 보는 버튼이 생겨요. 아래 칸을 비워 두면 캐릭터 기본 내용이 그대로 나와요.</p>
      <div className="ed-chips">
        {ch.versions.map((x, i) => (
          <button key={x.id} type="button" className={`ed-chip${i === vi ? ' on' : ''}`} onClick={() => setSel(i)}>{x.label || '(이름 없음)'}</button>
        ))}
        <button type="button" className="ed-chip ed-chip--add"
          onClick={() => { setChar(c => ({ versions: [...c.versions, { id: `${c.id}-v${newId()}`, label: '', image: '' }] })); setSel(ch.versions.length); }}>＋ 버전 추가</button>
      </div>
      {v && (
        <div className="ed-card" key={v.id}>
          <div className="ed-grid">
            <Fld label="버튼 이름"><KInput placeholder="예: 기본, AU, 성장" value={v.label} onChange={e => { const x = e.target.value; setVer(() => ({ label: x })); }} /></Fld>
            <Fld label="태그"><KInput placeholder="비우면 기본" value={v.tag ?? ''} onChange={e => { const x = e.target.value; setVer(() => ({ tag: x })); }} /></Fld>
            <Fld label="한 줄 소개"><KInput placeholder="비우면 기본" value={v.subtitle ?? ''} onChange={e => { const x = e.target.value; setVer(() => ({ subtitle: x })); }} /></Fld>
            <Fld label="짧은 설명"><KInput placeholder="비우면 기본" value={v.desc ?? ''} onChange={e => { const x = e.target.value; setVer(() => ({ desc: x })); }} /></Fld>
          </div>
          <ImageField label="스탠딩" value={v.image} onChange={x => setVer(() => ({ image: x }))} />
          <ColorField label="대표색(이 버전만)" value={v.color} onChange={x => setVer(() => ({ color: x }))} />
          <div className="cx-row">
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => { setChar(c => ({ versions: move(c.versions, vi, -1) })); setSel(Math.max(vi - 1, 0)); }}>◀ 앞으로</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => { setChar(c => ({ versions: move(c.versions, vi, 1) })); setSel(Math.min(vi + 1, ch.versions.length - 1)); }}>뒤로 ▶</button>
            {ch.versions.length > 1 && (
              <button type="button" className="btn btn-ghost cx-mini"
                onClick={() => del.ask(`「${v.label || '이름 없는 버전'}」 버전을 삭제할까요?`, () => { setChar(c => ({ versions: removeAt(c.versions, vi) })); setSel(Math.max(vi - 1, 0)); })}>이 버전 삭제</button>
            )}
          </div>
          <label className="cx-chk">
            <input type="checkbox" checked={!!v.tabs}
              onChange={e => { const on = e.target.checked; setVer(() => ({ tabs: on ? JSON.parse(JSON.stringify(ch.tabs)) as OcTab[] : undefined })); }} />
            이 버전만 다른 탭 내용 쓰기 (켜면 지금 탭을 복사해서 시작해요)
          </label>
          {v.tabs && (
            <TabsEditor<OcTab> tabs={v.tabs} withAuto autoLabel="관계 탭"
              make={() => ({ id: `t-${newId()}`, name: '', sections: [] })}
              edit={fn => setVer(cur => ({ tabs: fn(cur.tabs ?? []) }))} />
          )}
        </div>
      )}
      {del.element}
    </div>
  );
}

function CharEditor({ ch, setChar, chars }: { ch: OcChar; setChar: SetChar; chars: OcChar[] }) {
  const [sub, setSub] = useState<Sub>('basic');
  const txt = (label: string, value: string | undefined, set: (x: string) => Partial<OcChar>, ph?: string) => (
    <Fld label={label}><KInput placeholder={ph} value={value ?? ''} onChange={e => { const x = e.target.value; setChar(() => set(x)); }} /></Fld>
  );
  const setStats = (fn: (s: OcStat[]) => OcStat[]) => setChar(c => ({ stats: fn(c.stats) }));
  const hasFaction = !!(ch.faction || ch.badge.title || ch.badge.sub || ch.badge.image);

  return (
    <div className="ed-body">
      <EdTabs tabs={SUBS} value={sub} onChange={setSub} />

      {sub === 'basic' && (
        <>
          <div className="ed-grid">
            {txt('이름', ch.name, x => ({ name: x }))}
            {txt('영문 이름', ch.en, x => ({ en: x }))}
            {txt('태그', ch.tag, x => ({ tag: x }), '예: No.01 · 주인공')}
            {txt('한 줄 소개', ch.subtitle, x => ({ subtitle: x }))}
            <Fld label="짧은 설명" wide>
              <KTextarea value={ch.desc ?? ''} style={{ minHeight: 64 }} onChange={e => { const x = e.target.value; setChar(() => ({ desc: x })); }} />
            </Fld>
          </div>
          <div className="ed-card">
            <div className="ed-card-h">
              <b>진영</b><span>오른쪽 위 표시와, 관계 탭의 「같은 진영」 자동 목록에 쓰여요</span>
              {hasFaction && (
                <button type="button" className="btn btn-ghost cx-mini"
                  onClick={() => setChar(() => ({ faction: '', badge: { image: '', title: '', sub: '' } }))}>진영 지우기</button>
              )}
            </div>
            <div className="ed-grid">
              {txt('소속 진영', ch.faction, x => ({ faction: x }), '같은 글자끼리 묶여요')}
              {txt('표시 — 굵은 글자', ch.badge.title, x => ({ badge: { ...ch.badge, title: x } }))}
              {txt('표시 — 작은 글자', ch.badge.sub, x => ({ badge: { ...ch.badge, sub: x } }))}
            </div>
            <ImageField label="진영 로고 / SD" value={ch.badge.image} onChange={x => setChar(c => ({ badge: { ...c.badge, image: x } }))} />
          </div>
        </>
      )}

      {sub === 'look' && (
        <div className="ed-card">
          <ImageField label="목록 이미지" value={ch.thumb} onChange={x => setChar(() => ({ thumb: x }))} />
          <ColorField label="대표색" value={ch.color} onChange={x => setChar(() => ({ color: x }))} />
          <div className="cx-row">
            <span className="cx-lb oc-fl">스탠딩 높이</span>
            <KStep value={ch.standingSize ?? 780} min={300} max={1400} step={20} suffix="px" onChange={x => setChar(() => ({ standingSize: x }))} />
            <span className="cx-lb">스탠딩이 너무 크거나 작으면 여기서 조절해요</span>
          </div>
          <label className="cx-chk">
            <input type="checkbox" checked={ch.blendWhite} onChange={e => { const v = e.target.checked; setChar(() => ({ blendWhite: v })); }} />
            스탠딩 이미지의 흰 배경을 없애서 자연스럽게 얹기 (투명 PNG는 영향 없어요)
          </label>
        </div>
      )}

      {sub === 'stats' && (
        <div className="ed-card">
          <div className="ed-card-h"><b>능력치 막대</b><span>항목을 모두 지우면 막대가 숨겨져요</span></div>
          <div className="cx-row">
            <span className="cx-lb oc-fl">기본 최대치</span>
            <KStep value={ch.statMax} min={1} max={9999} step={ch.statMax >= 100 ? 10 : 1} onChange={x => setChar(() => ({ statMax: x }))} />
            <span className="cx-lb">막대가 가득 차는 값 (예: 10단계면 10)</span>
          </div>
          {ch.stats.map((s, i) => (
            <div className="cx-row" key={i}>
              <KInput placeholder="항목 이름" value={s.name} onChange={e => { const x = e.target.value; setStats(ss => patchAt(ss, i, { name: x })); }} />
              <span className="cx-lb">값</span>
              <KStep value={s.value} min={0} max={s.max ?? ch.statMax} step={1} onChange={x => setStats(ss => patchAt(ss, i, { value: x }))} />
              <span className="cx-lb">최대(0=기본)</span>
              <KStep value={s.max ?? 0} min={0} max={9999} step={1} onChange={x => setStats(ss => patchAt(ss, i, { max: x > 0 ? x : undefined }))} />
              <button type="button" className="btn btn-ghost cx-mini" onClick={() => setStats(ss => removeAt(ss, i))}>삭제</button>
            </div>
          ))}
          <div><button type="button" className="btn btn-ghost cx-mini"
            onClick={() => setStats(ss => [...ss, { name: '', value: Math.round(ch.statMax / 2) }])}>＋ 능력치 추가</button></div>
        </div>
      )}

      {sub === 'ver' && <VersionEditor ch={ch} setChar={setChar} />}

      {sub === 'tabs' && (
        <TabsEditor<OcTab> tabs={ch.tabs} withAuto autoLabel="관계 탭 (관계 목록 보여주기)"
          make={() => ({ id: `t-${newId()}`, name: '', sections: [] })}
          edit={fn => setChar(c => ({ tabs: fn(c.tabs) }))}
          extra={() => <RelationsEditor ch={ch} chars={chars} setChar={setChar} />} />
      )}
    </div>
  );
}

function OcEditor({ doc, edit, onlyId, onDelete, onOpen, onAdd, onRename }: {
  doc: OcDoc; edit: Edit; onlyId?: string; onDelete: (id: string) => void; onOpen: (id: string) => void; onAdd: () => void;
  onRename: (cur: string, next: string) => void;
}) {
  const del = useConfirmDelete();
  const setChar = (ci: number): SetChar => fn =>
    edit(d => ({ ...d, chars: d.chars.map((x, k) => (k === ci ? { ...x, ...fn(x) } : x)) }));

  /* 캐릭터 한 명만 고치는 화면 */
  if (onlyId) {
    const ci = doc.chars.findIndex(c => c.id === onlyId);
    const c = doc.chars[ci];
    if (!c) return <p className="hint" style={{ textAlign: 'center', padding: '40px 0' }}>캐릭터를 찾을 수 없습니다</p>;
    return (
      <div className="panel ed">
        <div className="cx-row">
          <Thumb src={thumbOf(c)} />
          <div className="ed-item-main"><b>{c.name || '새 캐릭터'}</b><small>{c.id}</small></div>
          <button type="button" className="btn btn-ghost cx-mini"
            onClick={() => del.ask(`「${c.name || c.id}」 캐릭터를 삭제할까요?`, () => onDelete(c.id), '이 캐릭터가 들어간 페어의 멤버 연결은 이름만 남게 됩니다.')}>이 캐릭터 삭제</button>
        </div>
        <SlugField key={c.id} base="/oc/" hint="이 캐릭터 화면의 주소예요 — 영문 소문자·숫자·하이픈만, 바꿔도 페어·관계의 연결은 따라가요" id={c.id} taken={doc.chars.filter(x => x.id !== c.id).map(x => x.id)} onRename={n => onRename(c.id, n)} />
        <CharEditor ch={c} setChar={setChar(ci)} chars={doc.chars} />
        {del.element}
      </div>
    );
  }

  /* 목록 편집 화면 — 한 줄에 한 명, 내용은 「편집」으로 들어가서 고친다 */
  return (
    <div className="panel ed">
      <div className="ed-card">
        <div className="ed-card-h"><b>목록 모양</b></div>
        <div className="cx-row">
          <div className="mini-seg">
            <button type="button" className={doc.grayscale ? 'on' : ''} onClick={() => edit(d => ({ ...d, grayscale: true }))}>카드: 흑백 → 올리면 컬러</button>
            <button type="button" className={!doc.grayscale ? 'on' : ''} onClick={() => edit(d => ({ ...d, grayscale: false }))}>카드: 항상 컬러</button>
          </div>
          <div className="mini-seg">
            <button type="button" className={doc.bgStanding ? 'on' : ''} onClick={() => edit(d => ({ ...d, bgStanding: true }))}>프로필 뒤 큰 스탠딩: 켜기</button>
            <button type="button" className={!doc.bgStanding ? 'on' : ''} onClick={() => edit(d => ({ ...d, bgStanding: false }))}>끄기</button>
          </div>
          {doc.bgStanding && (
            <>
              <span className="cx-lb">진하기</span>
              <KStep value={doc.bgOpacity} min={0} max={60} step={2} suffix="%" onChange={x => edit(d => ({ ...d, bgOpacity: x }))} />
            </>
          )}
        </div>
      </div>

      <div className="ed-card">
        <div className="ed-card-h"><b>캐릭터 {doc.chars.length}명</b><span>순서는 ▲▼, 내용은 「편집」을 눌러 고쳐요</span></div>
        {doc.chars.map((c, ci) => (
          <div className="ed-item" key={c.id}>
            <Thumb src={thumbOf(c)} />
            <div className="ed-item-main"><b>{c.name || '(이름 없음)'}</b><small>{c.tag || '-'} · {c.id}</small></div>
            <button type="button" className="btn btn-dark cx-mini" onClick={() => onOpen(c.id)}>편집</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(d => ({ ...d, chars: move(d.chars, ci, -1) }))}>▲</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(d => ({ ...d, chars: move(d.chars, ci, 1) }))}>▼</button>
            <button type="button" className="btn btn-ghost cx-mini"
              onClick={() => del.ask(`「${c.name || c.id}」 캐릭터를 삭제할까요?`, () => edit(d => ({ ...d, chars: removeAt(d.chars, ci) })), '이 캐릭터가 들어간 페어의 멤버 연결은 이름만 남게 됩니다.')}>삭제</button>
          </div>
        ))}
        <div><button type="button" className="btn btn-ghost cx-mini" onClick={onAdd}>＋ 캐릭터 추가</button></div>
      </div>
      {del.element}
    </div>
  );
}

/* ---------- 페이지 ---------- */

type Mode = { kind: 'all' } | { kind: 'one'; id: string; back: 'all' | 'view' } | null;

function OcInner() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const sp = useSearchParams();
  const params = useParams<{ id?: string }>();
  // /oc/주소 — 예전 /oc?c=주소 도 그대로 열린다
  let cid = sp.get('c') ?? '';
  if (params?.id) { try { cid = decodeURIComponent(params.id); } catch { cid = params.id; } }
  const [doc, save, loaded] = useOc();
  const [pairDoc, savePair] = usePair();
  const [mode, setMode] = useState<Mode>(null);
  const [draft, setDraft] = useState<OcDoc>(doc);
  const [renames, setRenames] = useState<Record<string, string>>({});   // 원래 주소 → 새 주소 (저장할 때 페어의 멤버 연결에도 반영)

  useEffect(() => { if (!isAdmin) setMode(null); }, [isAdmin]);

  const ch = cid ? doc.chars.find(c => c.id === cid) : undefined;
  const clone = () => JSON.parse(JSON.stringify(doc)) as OcDoc;
  const begin = (d: OcDoc, m: Mode) => { setDraft(d); setRenames({}); setMode(m); };
  const editAll = () => begin(clone(), { kind: 'all' });
  const editOne = (id: string) => begin(clone(), { kind: 'one', id, back: 'view' });
  /** 새 캐릭터 — SAVE를 눌러야 실제로 생기고, CANCEL하면 없던 일이 된다 */
  const addChar = (back: 'all' | 'view') => {
    const base = mode ? draft : clone();
    const id = uniqueId('char', base.chars.map(x => x.id));
    const next = { ...base, chars: [...base.chars, blankChar(id, base.chars.length + 1)] };
    if (mode) { setDraft(next); setMode({ kind: 'one', id, back }); } else begin(next, { kind: 'one', id, back });
  };
  /** 페이지 주소 바꾸기 — 캐릭터의 주소와 다른 캐릭터 관계 목록의 연결을 함께 바꾼다 */
  const rename = (cur: string, next: string) => {
    setDraft(d => ({
      ...d,
      chars: d.chars.map(c => (c.id === cur
        ? { ...c, id: next }
        : { ...c, relations: c.relations.map(r => (r.oc === cur ? { ...r, oc: next } : r)) })),
    }));
    setRenames(m => {
      const o = { ...m };
      const orig = Object.keys(o).find(k => o[k] === cur) ?? cur;
      if (orig === next) delete o[orig]; else o[orig] = next;
      return o;
    });
    setMode(m => (m && m.kind === 'one' && m.id === cur ? { ...m, id: next } : m));
  };
  const done = () => {
    const m = mode;
    save(draft);
    // 주소가 바뀐 캐릭터를 멤버로 둔 페어도 새 주소로 이어 준다
    if (Object.keys(renames).length) {
      savePair({
        ...pairDoc,
        pairs: pairDoc.pairs.map(p => ({
          ...p, members: p.members.map(x => (x.oc && renames[x.oc] ? { ...x, oc: renames[x.oc] } : x)),
        })),
      });
    }
    setRenames({});
    setMode(null);
    toast('저장되었습니다');
    if (m && m.kind === 'one' && m.back === 'view') router.push(`/oc/${encodeURIComponent(m.id)}`);
    else if (m && m.kind === 'all' && cid && !draft.chars.some(c => c.id === cid)) router.push('/oc');
  };
  const removeOne = (id: string) => {
    const next = { ...draft, chars: draft.chars.filter(c => c.id !== id) };
    if (mode && mode.kind === 'one' && mode.back === 'all') { setDraft(next); setMode({ kind: 'all' }); return; }
    save(next);
    setRenames({});
    setMode(null);
    toast('삭제되었습니다');
    router.push('/oc');
  };
  const edit: Edit = fn => setDraft(prev => fn(prev));
  const backToAll = mode && mode.kind === 'one' && mode.back === 'all';

  const actions = mode && (
    <>
      {backToAll && <button className="btn btn-ghost" onClick={() => setMode({ kind: 'all' })}>← 목록 편집으로</button>}
      {mode.kind === 'all' && <button className="btn btn-ghost" onClick={() => setDraft(defaultOc())}>예시로 되돌리기</button>}
      <button className="btn btn-dark" onClick={done}>SAVE</button>
      <button className="btn btn-ghost" onClick={() => { setMode(null); setRenames({}); }}>CANCEL</button>
    </>
  );

  return (
    <section className="page">
      {/* 제목은 오른쪽, 버튼은 왼쪽 — 프로필에서는 수정 버튼이 뒤로가기 옆(스테이지 안)에 있다 */}
      <div className="page-head cx-head">
        <PageTitle>OC</PageTitle>
        <EditableDesc k="oc-desc" def="Original Characters" />
        {isAdmin && (mode || !ch) && (
          <div className="head-actions">
            {mode ? actions : (
              <>
                <button className="btn btn-dark" onClick={editAll}>✎ 목록 편집</button>
                <button className="btn btn-ghost" onClick={() => addChar('view')}>＋ 캐릭터 추가</button>
              </>
            )}
          </div>
        )}
      </div>

      {loaded && (mode
        ? (
          <>
            <OcEditor key={mode.kind} doc={draft} edit={edit}
              onlyId={mode.kind === 'one' ? mode.id : undefined} onDelete={removeOne} onRename={rename}
              onOpen={id => setMode({ kind: 'one', id, back: 'all' })} onAdd={() => addChar('all')} />
            <div className="ed-bar">
              <span>{mode.kind === 'one' ? '이 캐릭터를 수정하는 중 — SAVE를 눌러야 저장돼요' : '목록을 편집하는 중 — SAVE를 눌러야 저장돼요'}</span>
              {actions}
            </div>
          </>
        )
        : ch ? <OcProfile key={ch.id} ch={ch} doc={doc} onEdit={isAdmin ? () => editOne(ch.id) : undefined} /> : <OcList doc={doc} />)}
    </section>
  );
}

export default function OcPage() {
  // useSearchParams는 Suspense 경계가 필요하다 (Next App Router)
  return <Suspense fallback={<section className="page" />}><OcInner /></Suspense>;
}
