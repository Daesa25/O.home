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
import { useRouter, useSearchParams } from 'next/navigation';
import './oc.css';
import { useAuth } from '@/lib/auth';
import { useOc, defaultOc, blankChar, OcDoc, OcChar, OcVersion, OcTab, OcStat } from '@/lib/ocStore';
import { usePair } from '@/lib/pairStore';
import { newId } from '@/lib/postStore';
import {
  SectionsView, TabsEditor, ImageField, ColorField, Thumb, BgBox, Pic, NavLink, RelCard,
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
        <NavLink key={c.id} className="oc-card" href={`/oc?c=${encodeURIComponent(c.id)}`}>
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
  const pairs = pairDoc.pairs.filter(p => p.members.some(m => m.oc === ch.id));
  const mates = ch.faction ? chars.filter(o => o.id !== ch.id && o.faction === ch.faction) : [];
  if (!pairs.length && !mates.length) return null;
  return (
    <div className="rel">
      {pairs.length > 0 && (
        <RelGroup title="Pair" count={pairs.length}>
          {pairs.map(p => {
            const others = p.members.filter(m => m.oc !== ch.id).map(m => {
              const oc = m.oc ? chars.find(o => o.id === m.oc) : undefined;
              return oc ? { name: oc.name, thumb: thumbOf(oc) } : { name: m.name ?? '', thumb: m.thumb ?? '' };
            });
            return (
              <RelCard key={p.id} href={`/pair?p=${encodeURIComponent(p.id)}`}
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
            <RelCard key={o.id} href={`/oc?c=${encodeURIComponent(o.id)}`} name={o.name} sub={o.en} thumb={thumbOf(o)} label={o.tag} />
          ))}
        </RelGroup>
      )}
    </div>
  );
}

/* ---------- 보기: 프로필 ---------- */

function OcProfile({ ch, doc }: { ch: OcChar; doc: OcDoc }) {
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
    <div className="oc-pf cx-theme"
      style={{ ...themeVars(m.color), '--stand-size': `${ch.standingSize ?? 780}px`, '--bg-op': doc.bgOpacity / 100 } as React.CSSProperties}>
      <NavLink className="oc-back" href="/oc" title="목록으로">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
      </NavLink>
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

      <figure className="oc-stand">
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="cx-row"><span className="cx-lb oc-fl">{label}</span>{children}</div>;
}

function VersionEditor({ ch, setChar }: { ch: OcChar; setChar: (fn: (c: OcChar) => Partial<OcChar>) => void }) {
  const del = useConfirmDelete();
  const setVer = (vi: number, fn: (v: OcVersion) => Partial<OcVersion>) =>
    setChar(c => ({ versions: c.versions.map((x, k) => (k === vi ? { ...x, ...fn(x) } : x)) }));
  return (
    <>
      <p className="hint" style={{ margin: 0 }}>버전이 2개 이상이면 프로필 왼쪽에 바꿔 보는 버튼이 생겨요. 아래 칸을 비워 두면 캐릭터 기본 내용이 그대로 나와요.</p>
      {ch.versions.map((v, vi) => (
        <div className="cx-box" key={v.id}>
          <div className="cx-row">
            <KInput placeholder="버튼 이름 (예: 기본, AU, 성장)" value={v.label}
              onChange={e => { const x = e.target.value; setVer(vi, () => ({ label: x })); }} />
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => setChar(c => ({ versions: move(c.versions, vi, -1) }))}>▲</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => setChar(c => ({ versions: move(c.versions, vi, 1) }))}>▼</button>
            {ch.versions.length > 1 && (
              <button type="button" className="btn btn-ghost cx-mini"
                onClick={() => del.ask(`「${v.label || '이름 없는 버전'}」 버전을 삭제할까요?`, () => setChar(c => ({ versions: removeAt(c.versions, vi) })))}>버전 삭제</button>
            )}
          </div>
          <ImageField label="스탠딩" value={v.image} onChange={x => setVer(vi, () => ({ image: x }))} />
          <ColorField label="대표색(이 버전만)" value={v.color} onChange={x => setVer(vi, () => ({ color: x }))} />
          <Field label="태그"><KInput placeholder="비우면 기본" value={v.tag ?? ''} onChange={e => { const x = e.target.value; setVer(vi, () => ({ tag: x })); }} /></Field>
          <Field label="한 줄 소개"><KInput placeholder="비우면 기본" value={v.subtitle ?? ''} onChange={e => { const x = e.target.value; setVer(vi, () => ({ subtitle: x })); }} /></Field>
          <Field label="짧은 설명"><KInput placeholder="비우면 기본" value={v.desc ?? ''} onChange={e => { const x = e.target.value; setVer(vi, () => ({ desc: x })); }} /></Field>
          <label className="cx-chk">
            <input type="checkbox" checked={!!v.tabs}
              onChange={e => {
                const on = e.target.checked;
                setVer(vi, () => ({ tabs: on ? JSON.parse(JSON.stringify(ch.tabs)) as OcTab[] : undefined }));
              }} />
            이 버전만 다른 탭 내용 쓰기 (켜면 지금 탭을 복사해서 시작해요)
          </label>
          {v.tabs && (
            <TabsEditor<OcTab> tabs={v.tabs} withAuto
              make={() => ({ id: `t-${newId()}`, name: '', sections: [] })}
              edit={fn => setVer(vi, cur => ({ tabs: fn(cur.tabs ?? []) }))} />
          )}
        </div>
      ))}
      <div><button type="button" className="btn btn-ghost cx-mini"
        onClick={() => setChar(c => ({ versions: [...c.versions, { id: `${c.id}-v${newId()}`, label: '', image: '' }] }))}>＋ 버전 추가</button></div>
      {del.element}
    </>
  );
}

function CharEditor({ ch, setChar }: { ch: OcChar; setChar: (fn: (c: OcChar) => Partial<OcChar>) => void }) {
  const txt = (label: string, value: string | undefined, set: (x: string) => Partial<OcChar>, ph?: string) => (
    <Field label={label}>
      <KInput placeholder={ph} value={value ?? ''} onChange={e => { const x = e.target.value; setChar(() => set(x)); }} />
    </Field>
  );
  const setStats = (fn: (s: OcStat[]) => OcStat[]) => setChar(c => ({ stats: fn(c.stats) }));
  return (
    <div className="oc-ed-char">
      <p className="hint" style={{ margin: 0 }}>고유 이름: <b>{ch.id}</b> — 주소와 페어 연결에 쓰여서 바꿀 수 없어요.</p>
      {txt('이름', ch.name, x => ({ name: x }))}
      {txt('영문 이름', ch.en, x => ({ en: x }))}
      {txt('태그', ch.tag, x => ({ tag: x }), '예: No.01 · 주인공')}
      {txt('한 줄 소개', ch.subtitle, x => ({ subtitle: x }))}
      <Field label="짧은 설명">
        <KTextarea value={ch.desc ?? ''} style={{ minHeight: 56 }} onChange={e => { const x = e.target.value; setChar(() => ({ desc: x })); }} />
      </Field>
      <ImageField label="목록 이미지" value={ch.thumb} onChange={x => setChar(() => ({ thumb: x }))} />
      <ColorField label="대표색" value={ch.color} onChange={x => setChar(() => ({ color: x }))} />
      <div className="cx-row">
        <span className="cx-lb oc-fl">스탠딩 높이</span>
        <KStep value={ch.standingSize ?? 780} min={300} max={1400} step={20} suffix="px"
          onChange={x => setChar(() => ({ standingSize: x }))} />
      </div>
      {txt('소속 진영', ch.faction, x => ({ faction: x }), '같은 글자끼리 관계 탭에 모여요')}

      <h5 className="oc-ed-h">진영 로고 / SD (오른쪽 위)</h5>
      <ImageField label="이미지" value={ch.badge.image} onChange={x => setChar(c => ({ badge: { ...c.badge, image: x } }))} />
      <Field label="굵은 글자"><KInput value={ch.badge.title ?? ''} onChange={e => { const x = e.target.value; setChar(c => ({ badge: { ...c.badge, title: x } })); }} /></Field>
      <Field label="작은 글자"><KInput value={ch.badge.sub ?? ''} onChange={e => { const x = e.target.value; setChar(c => ({ badge: { ...c.badge, sub: x } })); }} /></Field>

      <h5 className="oc-ed-h">능력치 막대 <small>비우면 숨겨져요</small></h5>
      <div className="cx-row">
        <span className="cx-lb oc-fl">기본 최대치</span>
        <KStep value={ch.statMax} min={1} max={9999} step={ch.statMax >= 100 ? 10 : 1}
          onChange={x => setChar(() => ({ statMax: x }))} />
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
      <div><button type="button" className="btn btn-ghost cx-mini" onClick={() => setStats(ss => [...ss, { name: '', value: Math.round(ch.statMax / 2) }])}>＋ 능력치 추가</button></div>

      <h5 className="oc-ed-h">스탠딩 버전</h5>
      <VersionEditor ch={ch} setChar={setChar} />

      <h5 className="oc-ed-h">탭 내용 <small>프로필 오른쪽 탭 버튼과 그 안의 내용</small></h5>
      <TabsEditor<OcTab> tabs={ch.tabs} withAuto
        make={() => ({ id: `t-${newId()}`, name: '', sections: [] })}
        edit={fn => setChar(c => ({ tabs: fn(c.tabs) }))} />
    </div>
  );
}

function OcEditor({ doc, edit, onlyId, onDelete }: { doc: OcDoc; edit: Edit; onlyId?: string; onDelete: (id: string) => void }) {
  const del = useConfirmDelete();
  const [openId, setOpenId] = useState<string>(doc.chars[0]?.id ?? '');
  const setChar = (ci: number) => (fn: (c: OcChar) => Partial<OcChar>) =>
    edit(d => ({ ...d, chars: d.chars.map((x, k) => (k === ci ? { ...x, ...fn(x) } : x)) }));

  /* 캐릭터 한 명만 고치는 화면 (프로필의 「이 캐릭터 수정」, 「캐릭터 추가」) */
  if (onlyId) {
    const ci = doc.chars.findIndex(c => c.id === onlyId);
    const c = doc.chars[ci];
    if (!c) return <p className="hint" style={{ textAlign: 'center', padding: '40px 0' }}>캐릭터를 찾을 수 없습니다</p>;
    return (
      <div className="panel oc-ed">
        <div className="cx-row">
          <Thumb src={thumbOf(c)} />
          <b className="oc-ed-name">{c.name || '새 캐릭터'}</b>
          <span className="cx-lb">{c.id}</span>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn btn-ghost cx-mini"
            onClick={() => del.ask(`「${c.name || c.id}」 캐릭터를 삭제할까요?`, () => onDelete(c.id), '이 캐릭터가 들어간 페어의 멤버 연결은 이름만 남게 됩니다.')}>이 캐릭터 삭제</button>
        </div>
        <CharEditor ch={c} setChar={setChar(ci)} />
        <p className="hint" style={{ margin: 0 }}>SAVE를 눌러야 저장돼요. 이미지는 올리는 즉시 저장소에 올라가요.</p>
        {del.element}
      </div>
    );
  }

  return (
    <div className="panel oc-ed">
      <div className="cx-row">
        <div className="mini-seg">
          <button type="button" className={doc.grayscale ? 'on' : ''} onClick={() => edit(d => ({ ...d, grayscale: true }))}>목록: 흑백→컬러</button>
          <button type="button" className={!doc.grayscale ? 'on' : ''} onClick={() => edit(d => ({ ...d, grayscale: false }))}>목록: 항상 컬러</button>
        </div>
        <div className="mini-seg">
          <button type="button" className={doc.bgStanding ? 'on' : ''} onClick={() => edit(d => ({ ...d, bgStanding: true }))}>뒤 스탠딩 켜기</button>
          <button type="button" className={!doc.bgStanding ? 'on' : ''} onClick={() => edit(d => ({ ...d, bgStanding: false }))}>끄기</button>
        </div>
        {doc.bgStanding && (
          <>
            <span className="cx-lb">진하기</span>
            <KStep value={doc.bgOpacity} min={0} max={60} step={2} suffix="%" onChange={x => edit(d => ({ ...d, bgOpacity: x }))} />
          </>
        )}
      </div>

      {doc.chars.map((c, ci) => (
        <div className="cx-box" key={c.id}>
          <div className="cx-row">
            <Thumb src={thumbOf(c)} />
            <b className="oc-ed-name">{c.name || '(이름 없음)'}</b>
            <span className="cx-lb">{c.id}</span>
            <span style={{ flex: 1 }} />
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => setOpenId(openId === c.id ? '' : c.id)}>{openId === c.id ? '접기' : '편집'}</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(d => ({ ...d, chars: move(d.chars, ci, -1) }))}>▲</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(d => ({ ...d, chars: move(d.chars, ci, 1) }))}>▼</button>
            <button type="button" className="btn btn-ghost cx-mini"
              onClick={() => del.ask(`「${c.name || c.id}」 캐릭터를 삭제할까요?`, () => edit(d => ({ ...d, chars: removeAt(d.chars, ci) })), '이 캐릭터가 들어간 페어의 멤버 연결은 이름만 남게 됩니다.')}>삭제</button>
          </div>
          {openId === c.id && <CharEditor ch={c} setChar={setChar(ci)} />}
        </div>
      ))}
      <div><button type="button" className="btn btn-ghost cx-mini"
        onClick={() => {
          const id = uniqueId('char', doc.chars.map(x => x.id));
          setOpenId(id);
          edit(d => ({ ...d, chars: [...d.chars, blankChar(id, d.chars.length + 1)] }));
        }}>＋ 캐릭터 추가</button></div>

      <p className="hint" style={{ margin: 0 }}>SAVE를 눌러야 저장돼요. 이미지는 올리는 즉시 저장소에 올라가고, 어디에도 쓰이지 않으면 환경설정의 이미지 정리에서 지울 수 있어요.</p>
      {del.element}
    </div>
  );
}

/* ---------- 페이지 ---------- */

type Mode = { kind: 'all' } | { kind: 'one'; id: string } | null;

function OcInner() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const sp = useSearchParams();
  const cid = sp.get('c') ?? '';
  const [doc, save, loaded] = useOc();
  const [mode, setMode] = useState<Mode>(null);
  const [draft, setDraft] = useState<OcDoc>(doc);

  useEffect(() => { if (!isAdmin) setMode(null); }, [isAdmin]);

  const ch = cid ? doc.chars.find(c => c.id === cid) : undefined;
  const clone = () => JSON.parse(JSON.stringify(doc)) as OcDoc;
  const editAll = () => { setDraft(clone()); setMode({ kind: 'all' }); };
  const editOne = (id: string) => { setDraft(clone()); setMode({ kind: 'one', id }); };
  /** 새 캐릭터 — SAVE를 눌러야 실제로 생기고, CANCEL하면 없던 일이 된다 */
  const addOne = () => {
    const d = clone();
    const id = uniqueId('char', d.chars.map(x => x.id));
    d.chars.push(blankChar(id, d.chars.length + 1));
    setDraft(d);
    setMode({ kind: 'one', id });
  };
  const done = () => {
    const m = mode;
    save(draft);
    setMode(null);
    toast('저장되었습니다');
    if (m && m.kind === 'one') router.push(`/oc?c=${encodeURIComponent(m.id)}`);
  };
  const removeOne = (id: string) => {
    save({ ...draft, chars: draft.chars.filter(c => c.id !== id) });
    setMode(null);
    toast('삭제되었습니다');
    router.push('/oc');
  };
  const edit: Edit = fn => setDraft(prev => fn(prev));

  return (
    <section className="page">
      <div className="page-head">
        <PageTitle>OC</PageTitle>
        <EditableDesc k="oc-desc" def="Original Characters" />
        {isAdmin && (
          <div className="head-actions">
            {mode ? (
              <>
                {mode.kind === 'all' && <button className="btn btn-ghost" onClick={() => setDraft(defaultOc())}>예시로 되돌리기</button>}
                <button className="btn btn-dark" onClick={done}>SAVE</button>
                <button className="btn btn-ghost" onClick={() => setMode(null)}>CANCEL</button>
              </>
            ) : ch ? (
              <button className="btn btn-dark" onClick={() => editOne(ch.id)}>✎ 이 캐릭터 수정</button>
            ) : (
              <>
                <button className="btn btn-ghost" onClick={addOne}>＋ 캐릭터 추가</button>
                <button className="btn btn-dark" onClick={editAll}>✎ 목록 편집</button>
              </>
            )}
          </div>
        )}
      </div>

      {loaded && (mode
        ? <OcEditor key={mode.kind === 'one' ? mode.id : 'all'} doc={draft} edit={edit} onlyId={mode.kind === 'one' ? mode.id : undefined} onDelete={removeOne} />
        : ch ? <OcProfile key={ch.id} ch={ch} doc={doc} /> : <OcList doc={doc} />)}
    </section>
  );
}

export default function OcPage() {
  // useSearchParams는 Suspense 경계가 필요하다 (Next App Router)
  return <Suspense fallback={<section className="page" />}><OcInner /></Suspense>;
}
