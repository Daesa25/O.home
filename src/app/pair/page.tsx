'use client';
/**
 * Pair 페이지 — 참고 사이트(OC-homepage)의 Pair 화면을 O.home 구조로 옮긴 것.
 *
 *   /pair          : 페어 카드 목록
 *   /pair?p=<id>   : 페어 화면 — 커버(양쪽 클로즈업 + 가운데 스탠딩 + 이름·도장·날짜)와
 *                    아래 탭(타임라인 · 로그 · 갤러리 등)을 누르면 오른쪽에서 내용 칸이 열린다
 *
 * 내용은 전부 설정 한 칸(ohome.pair.v1)에 저장되고, 관리자는 ✎ EDIT으로 이 자리에서 고친다.
 * 멤버는 OC 목록의 캐릭터(눌러서 프로필로 이동) 또는 직접 적은 외부 캐릭터(최대 4명)다.
 */
import React, { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import './pair.css';
import { useAuth } from '@/lib/auth';
import { useOc, OcChar } from '@/lib/ocStore';
import {
  usePair, defaultPair, blankPair,
  PairDoc, Pair, PairMember, PairStanding, PairTab, PairTabKind, PairTimeline, PairEvent, PairLog, PairSpeaker,
} from '@/lib/pairStore';
import { newId } from '@/lib/postStore';
import {
  SectionsView, SectionsEditor, ImageField, ColorField, Thumb, BgBox, Pic, NavLink, RelCard, Upload, Fld, EdTabs, SlugField,
  safeHref, themeVars, move, patchAt, removeAt, uniqueId,
} from '@/components/owner/shared';
import { KInput, KTextarea, KStep } from '@/components/ui/Kit';
import { Lightbox } from '@/components/ui/Lightbox';
import { useConfirmDelete } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

/** 배열을 n칸으로 맞춘다 (클로즈업 이미지가 멤버 수보다 짧을 때 자리바꿈이 어긋나지 않게) */
const padTo = (a: string[], n: number): string[] => Array.from({ length: Math.max(a.length, n) }, (_, k) => a[k] ?? '');

const thumbOf = (c: OcChar) => c.thumb || c.versions[0]?.image || '';

interface MemberInfo { name: string; en: string; thumb: string; href: string }
/** 멤버 하나의 이름·이미지·이동 주소 — OC 멤버는 OC 목록에서 찾아온다 */
function memberInfo(m: PairMember, chars: OcChar[]): MemberInfo {
  if (m.oc) {
    const c = chars.find(x => x.id === m.oc);
    if (c) return { name: c.name, en: c.en ?? '', thumb: thumbOf(c), href: `/oc/${encodeURIComponent(c.id)}` };
    return { name: m.name || m.oc, en: m.en ?? '', thumb: m.thumb ?? '', href: '' };
  }
  return { name: m.name ?? '', en: m.en ?? '', thumb: m.thumb ?? '', href: safeHref(m.link) ?? '' };
}

/* ---------- 보기: 목록 ---------- */

function PairList({ doc, chars }: { doc: PairDoc; chars: OcChar[] }) {
  if (!doc.pairs.length) return <p className="hint" style={{ textAlign: 'center', padding: '60px 0' }}>아직 페어가 없습니다</p>;
  return (
    <div className="panel pr-grid is-fit">
      {doc.pairs.map(p => {
        const mems = p.members.map(m => memberInfo(m, chars));
        return (
          <RelCard key={p.id} href={`/pair/${encodeURIComponent(p.id)}`} name={p.name}
            sub={p.en || mems.map(m => m.name).join(' × ')} thumb={p.thumb || mems[0]?.thumb} label={p.relation} />
        );
      })}
    </div>
  );
}

/* ---------- 보기: 타임라인 ---------- */

function Timeline({ timelines }: { timelines: PairTimeline[] }) {
  const [li, setLi] = useState(0);
  const [ei, setEi] = useState(0);
  const line = timelines[li] ?? timelines[0];
  if (!line) return <p className="pr-empty">타임라인을 넣어 주세요</p>;
  const evs = line.events;
  const n = evs.length;
  const GAP = 170, PADL = 70, PADR = 90;
  const ev: PairEvent | undefined = evs[ei];
  const pad = (x: number) => (x < 10 ? '0' : '') + x;

  return (
    <div className="tl">
      {timelines.length > 1 && (
        <div className="tl-switch">
          {timelines.map((t, i) => (
            <button key={t.id} type="button" className={`tl-switch-btn${i === li ? ' is-active' : ''}`}
              onClick={() => { setLi(i); setEi(0); }}>{t.name || `Timeline ${i + 1}`}</button>
          ))}
        </div>
      )}
      {line.desc && <p className="tl-desc">{line.desc}</p>}
      <div className="tl-scroll">
        <div className="tl-track" style={{ width: Math.max(PADL + PADR + Math.max(n - 1, 1) * GAP, 0) }}>
          <span className="tl-axis" />
          {evs.map((e, i) => (
            <div key={i} role="button" tabIndex={0} className={`tl-item ${i % 2 ? 'is-down' : 'is-up'}${i === ei ? ' is-active' : ''}`}
              style={{
                left: n === 1 ? PADL : `calc(${PADL}px + (100% - ${PADL + PADR}px) * ${i / (n - 1)})`,
                '--dot': `${({ 1: 12, 2: 20, 3: 30 } as Record<number, number>)[e.size] ?? 16}px`,
                '--stick': `${34 + ((i * 37) % 46)}px`,
              } as React.CSSProperties}
              onMouseEnter={() => setEi(i)} onFocus={() => setEi(i)} onClick={() => setEi(i)}
              onKeyDown={x => { if (x.key === 'Enter' || x.key === ' ') setEi(i); }}>
              <span className="tl-dot" />
              <span className="tl-stick" />
              <span className="tl-label">
                <strong>{pad(i + 1)}. {e.title}</strong>
                {e.date && <span>{e.date}</span>}
              </span>
            </div>
          ))}
        </div>
      </div>
      {ev && (
        <div className="tl-info" key={`${li}-${ei}`}>
          <span className="tl-info-date">{ev.date}</span>
          <strong className="tl-info-title">{pad(ei + 1)}. {ev.title}</strong>
          {ev.text && <p className="tl-info-text">{ev.text}</p>}
        </div>
      )}
    </div>
  );
}

/* ---------- 보기: TRPG 로그 ---------- */

const GM_NAMES = ['GM', 'KP', 'DM', 'ST', 'GL'];
interface LogLine { type: 'scene' | 'system' | 'desc' | 'say'; name?: string; text: string }

/** 붙여넣은 로그 글을 한 줄씩 — 「이름: 대사」는 말풍선, 「# 제목」은 장면 구분선, 「> 내용」은 시스템, 나머지는 지문 */
function parseRaw(raw: string): LogLine[] {
  const out: LogLine[] = [];
  raw.split(/\r?\n/).forEach(line => {
    const t = line.trim();
    if (!t) return;
    if (t.startsWith('#')) { out.push({ type: 'scene', text: t.replace(/^#+\s*/, '') }); return; }
    if (t.startsWith('>')) { out.push({ type: 'system', text: t.replace(/^>\s*/, '') }); return; }
    const m = t.match(/^([^:：]{1,20})\s*[:：]\s*(.+)$/);
    if (m) out.push({ type: 'say', name: m[1].trim(), text: m[2] });
    else out.push({ type: 'desc', text: t });
  });
  return out;
}

function Avatar({ name, image }: { name: string; image?: string }) {
  return <BgBox src={image} className="lg-av">{image ? null : name.charAt(0)}</BgBox>;
}

function LogDoc({ lg }: { lg: PairLog }) {
  const lines = parseRaw(lg.raw);
  const sp = (name: string): PairSpeaker | undefined => lg.speakers.find(s => s.name === name);
  let prev: string | null = null;
  const href = safeHref(lg.link);
  return (
    <div className="lg-doc">
      <div className="lg-head">
        <div className="lg-head-top">
          {lg.system && <span className="lg-tag">{lg.system}</span>}
          {lg.date && <span className="lg-date">{lg.date}</span>}
        </div>
        <h4 className="lg-title">{lg.title}</h4>
        {(lg.gm || lg.players) && (
          <dl className="lg-meta">
            {lg.gm && <><dt>GM</dt><dd>{lg.gm}</dd></>}
            {lg.players && <><dt>PL</dt><dd>{lg.players}</dd></>}
          </dl>
        )}
        {lg.desc && <p className="lg-desc">{lg.desc}</p>}
        {href && <a className="lg-link" href={href} target="_blank" rel="noopener noreferrer">원본 보기 ↗</a>}
      </div>
      <div className="lg-body">
        {lines.map((ln, i) => {
          if (ln.type === 'scene') { prev = null; return <div className="lg-scene" key={i}><span>{ln.text}</span></div>; }
          if (ln.type === 'system') { prev = null; return <div className="lg-system" key={i}><span>{ln.text}</span></div>; }
          if (ln.type === 'desc') { prev = null; return <p className="lg-descline" key={i}>{ln.text}</p>; }
          const name = ln.name ?? '';
          const s = sp(name);
          const isGm = GM_NAMES.includes(name.toUpperCase()) || (!!lg.gm && name === lg.gm);
          const cont = prev === name;
          prev = name;
          return (
            <div key={i} className={`lg-say${s?.side === 'right' ? ' is-right' : ''}${isGm ? ' is-gm' : ''}${cont ? ' is-cont' : ''}`}>
              <Avatar name={name} image={s?.image} />
              <div className="lg-col">
                <span className="lg-name">{name}</span>
                <p className="lg-bubble">{ln.text}</p>
              </div>
            </div>
          );
        })}
        {!lines.length && <p className="pr-empty">로그 내용을 넣어 주세요</p>}
      </div>
    </div>
  );
}

function Logs({ logs }: { logs: PairLog[] }) {
  const [i, setI] = useState(0);
  const lg = logs[i] ?? logs[0];
  if (!lg) return <p className="pr-empty">로그를 넣어 주세요</p>;
  return (
    <div className="lg">
      <div className="lg-list">
        {logs.map((l, k) => (
          <button key={l.id} type="button" className={`lg-card${k === i ? ' is-active' : ''}`} onClick={() => setI(k)}>
            {l.system && <span className="lg-card-sys">{l.system}</span>}
            <strong className="lg-card-title">{l.title || `Log ${k + 1}`}</strong>
            {l.date && <span className="lg-card-date">{l.date}</span>}
          </button>
        ))}
      </div>
      <div className="lg-view" key={lg.id}><LogDoc lg={lg} /></div>
    </div>
  );
}

/* ---------- 보기: 페어 화면 ---------- */

function Portrait({ info, img }: { info: MemberInfo; img?: string }) {
  const inner = (
    <>
      <BgBox src={img || info.thumb} className="pr-portrait-img">
        {info.href && <span className="pr-portrait-go">PROFILE →</span>}
      </BgBox>
      <span className="pr-portrait-name">
        <strong>{info.name}</strong>
        {info.en && <span>{info.en}</span>}
      </span>
    </>
  );
  return info.href
    ? <NavLink className="pr-portrait" href={info.href} title={`${info.name} 프로필 보기`}>{inner}</NavLink>
    : <div className="pr-portrait">{inner}</div>;
}

function PairProfile({ pair, doc, chars, actions }: { pair: Pair; doc: PairDoc; chars: OcChar[]; actions?: React.ReactNode }) {
  const [tab, setTab] = useState(0);          // 0 = 커버, 1~ = pair.tabs
  const [si, setSi] = useState(0);            // 스탠딩 버전
  const [lb, setLb] = useState<{ srcs: string[]; i: number } | null>(null);
  const mems = pair.members.slice(0, 4).map(m => memberInfo(m, chars));
  const stands: PairStanding[] = pair.standings.length ? pair.standings : [{ id: 'st0', label: '', image: '' }];
  const st = stands[si] ?? stands[0];
  const multi = stands.length > 1;
  const half = Math.ceil(mems.length / 2);
  const left = mems.slice(0, half);
  const right = mems.slice(half);
  const script = st.script || pair.script || pair.en || '';
  const t: PairTab | undefined = tab > 0 ? pair.tabs[tab - 1] : undefined;
  const wide = t?.kind === 'timeline' || t?.kind === 'logs';
  const hasStamp = !!(pair.stamp.title || pair.stamp.text || multi);
  const dt = pair.date;

  return (
    <div className="pr-cover cx-theme" style={{ ...themeVars(st.color || pair.color), '--stand-size': `${st.size ?? pair.standingSize ?? 800}px` } as React.CSSProperties}>
      <div className={`pr-frame${t ? ' is-detail' : ''}${wide ? ' is-wide' : ''}`}>
        <div className={`pr-side pr-side--l${left.length > 1 ? ' is-stacked' : ''}`}>
          {left.map((m, i) => <Portrait key={i} info={m} img={pair.portraits[i]} />)}
        </div>
        {right.length > 0 && (
          <div className={`pr-side pr-side--r${right.length > 1 ? ' is-stacked' : ''}`}>
            {right.map((m, i) => <Portrait key={i} info={m} img={pair.portraits[half + i]} />)}
          </div>
        )}
        {script && <p className="pr-script" key={script}>{script}</p>}

        <figure className="pr-stand">
          {st.image
            ? <Pic key={`${st.id}-${st.image}`} src={st.image} alt={`${pair.name} ${st.label}`} className="pr-stand-img" />
            : <div className="pr-stand-ph">{(st.label || 'PAIR')} STANDING</div>}
        </figure>

        <div className="pr-title">
          {pair.relation && <span className="pr-rel">{pair.relation}</span>}
          <h2 className="pr-name">{pair.name}</h2>
          <p className="pr-en">{mems.map(m => m.name).join('  ×  ')}</p>
          {pair.desc && <p className="pr-desc">{pair.desc}</p>}
        </div>

        {hasStamp && (
          <div className={`pr-stamp${multi ? ' is-clickable' : ''}`} title={multi ? '눌러서 스탠딩 바꾸기' : undefined}
            onClick={multi ? () => setSi((si + 1) % stands.length) : undefined}>
            {pair.stamp.title && <strong>{pair.stamp.title}</strong>}
            {pair.stamp.text && <span>{pair.stamp.text}</span>}
            {multi && <span className="pr-stamp-ver">{st.label ? `${st.label}  ` : ''}{si + 1} / {stands.length}</span>}
          </div>
        )}

        {(dt.big || dt.sub || dt.small) && (
          <div className="pr-date">
            {dt.big && <strong className="pr-date-big">{dt.big}</strong>}
            {dt.sub && <span className="pr-date-sub">{dt.sub}</span>}
            {dt.small && <span className="pr-date-small">{dt.small}</span>}
          </div>
        )}

        {t && (
          <div className="pr-detail" key={t.id}>
            <p className="pr-detail-title">{t.name}</p>
            {t.kind === 'timeline' && <Timeline timelines={t.timelines} />}
            {t.kind === 'logs' && <Logs logs={t.logs} />}
            {t.kind === 'sections' && <SectionsView sections={t.sections} onOpen={(srcs, i) => setLb({ srcs, i })} />}
          </div>
        )}
      </div>

      <div className="pr-foot">
        <div className="pr-foot-l">{actions}</div>
        <nav className="pr-nav">
          {[doc.coverTab || 'Cover', ...pair.tabs.map(x => x.name)].map((name, i) => (
            <button key={i} type="button" className={`pr-nav-btn${i === tab ? ' is-active' : ''}`} onClick={() => setTab(i)}>{name}</button>
          ))}
        </nav>
        <div />
      </div>
      {lb && <Lightbox srcs={lb.srcs} index={lb.i} onClose={() => setLb(null)} />}
    </div>
  );
}

/* ---------- 편집 ---------- */

type Edit = (fn: (d: PairDoc) => PairDoc) => void;
type SetPair = (fn: (p: Pair) => Partial<Pair>) => void;
type PSub = 'basic' | 'members' | 'stand' | 'deco' | 'tabs';
const PSUBS: { key: PSub; label: string }[] = [
  { key: 'basic', label: '기본 정보' },
  { key: 'members', label: '멤버' },
  { key: 'stand', label: '스탠딩' },
  { key: 'deco', label: '도장 · 날짜' },
  { key: 'tabs', label: '탭 (타임라인·로그…)' },
];

function MembersEditor({ pair, setPair, chars }: { pair: Pair; setPair: SetPair; chars: OcChar[] }) {
  const setMem = (mi: number, fn: (m: PairMember) => Partial<PairMember>) =>
    setPair(p => ({ members: p.members.map((x, k) => (k === mi ? { ...x, ...fn(x) } : x)) }));
  return (
    <div className="ed-card">
      <div className="ed-card-h"><b>멤버</b><span>최대 4명 — OC에서 만든 캐릭터를 눌러 고르면 이름·이미지가 따라오고, 누르면 그 프로필로 이동해요</span></div>
      {pair.members.map((m, mi) => (
        <div className="ed-rel" key={mi}>
          <div className="cx-row">
            <b className="pr-ed-n">{mi + 1}</b>
            <div className="pr-pick">
              {chars.map(c => (
                <button key={c.id} type="button" className={`pr-chip${m.oc === c.id ? ' on' : ''}`} onClick={() => setMem(mi, () => ({ oc: c.id }))} title={c.id}>
                  <Thumb src={thumbOf(c)} /><span>{c.name || c.id}</span>
                </button>
              ))}
              <button type="button" className={`pr-chip pr-chip--text${m.oc === undefined ? ' on' : ''}`} onClick={() => setMem(mi, () => ({ oc: undefined }))}>직접 입력</button>
            </div>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => setPair(p => ({ members: move(p.members, mi, -1), portraits: move(padTo(p.portraits, p.members.length), mi, -1) }))}>▲</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => setPair(p => ({ members: move(p.members, mi, 1), portraits: move(padTo(p.portraits, p.members.length), mi, 1) }))}>▼</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => setPair(p => ({ members: removeAt(p.members, mi), portraits: removeAt(p.portraits, mi) }))}>빼기</button>
          </div>
          {m.oc !== undefined && !chars.some(c => c.id === m.oc) && (
            <p className="hint" style={{ margin: 0 }}>고른 캐릭터({m.oc})가 OC 목록에 없어요(삭제됐을 수 있어요). 위에서 다시 골라 주세요.</p>
          )}
          {m.oc === undefined && (
            <div className="ed-grid">
              <Fld label="이름"><KInput value={m.name ?? ''} onChange={e => { const x = e.target.value; setMem(mi, () => ({ name: x })); }} /></Fld>
              <Fld label="영문"><KInput value={m.en ?? ''} onChange={e => { const x = e.target.value; setMem(mi, () => ({ en: x })); }} /></Fld>
              <Fld label="눌렀을 때 주소 (비우면 이동 없음)" wide><KInput placeholder="https://..." value={m.link ?? ''} onChange={e => { const x = e.target.value; setMem(mi, () => ({ link: x })); }} /></Fld>
            </div>
          )}
          {m.oc === undefined && <ImageField label="이미지" value={m.thumb} onChange={x => setMem(mi, () => ({ thumb: x }))} />}
          <ImageField label="클로즈업" value={pair.portraits[mi]}
            onChange={x => setPair(p => ({ portraits: padTo(p.portraits, Math.max(p.members.length, mi + 1)).map((v, k) => (k === mi ? x : v)) }))} />
        </div>
      ))}
      {pair.members.length < 4 && (
        <div><button type="button" className="btn btn-ghost cx-mini"
          onClick={() => setPair(p => ({ members: [...p.members, { oc: chars[0]?.id ?? '' }] }))}>＋ 멤버 추가</button></div>
      )}
    </div>
  );
}

function TimelineEditor({ tls, edit }: { tls: PairTimeline[]; edit: (fn: (t: PairTimeline[]) => PairTimeline[]) => void }) {
  const del = useConfirmDelete();
  const [sel, setSel] = useState(0);
  const li = Math.min(sel, Math.max(tls.length - 1, 0));
  const t: PairTimeline | undefined = tls[li];
  const setTl = (fn: (t: PairTimeline) => Partial<PairTimeline>) => edit(ts => ts.map((x, k) => (k === li ? { ...x, ...fn(x) } : x)));
  const setEv = (ei: number, p: Partial<PairEvent>) => setTl(x => ({ events: patchAt(x.events, ei, p) }));
  return (
    <div className="ed-body">
      <div className="ed-chips">
        {tls.map((x, i) => <button key={x.id} type="button" className={`ed-chip${i === li ? ' on' : ''}`} onClick={() => setSel(i)}>{x.name || '(이름 없음)'}</button>)}
        <button type="button" className="ed-chip ed-chip--add"
          onClick={() => { edit(ts => [...ts, { id: `tl-${newId()}`, name: '', events: [] }]); setSel(tls.length); }}>＋ 타임라인 추가</button>
      </div>
      {t ? (
        <div className="ed-card" key={t.id}>
          <div className="ed-grid">
            <Fld label="타임라인 이름"><KInput placeholder="예: 본편, AU" value={t.name} onChange={e => { const x = e.target.value; setTl(() => ({ name: x })); }} /></Fld>
            <Fld label="설명 (선택)"><KInput value={t.desc ?? ''} onChange={e => { const x = e.target.value; setTl(() => ({ desc: x })); }} /></Fld>
          </div>
          <div className="cx-row">
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => { edit(ts => move(ts, li, -1)); setSel(Math.max(li - 1, 0)); }}>◀ 앞으로</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => { edit(ts => move(ts, li, 1)); setSel(Math.min(li + 1, tls.length - 1)); }}>뒤로 ▶</button>
            <button type="button" className="btn btn-ghost cx-mini"
              onClick={() => del.ask(`「${t.name || '이름 없는 타임라인'}」을 삭제할까요?`, () => { edit(ts => removeAt(ts, li)); setSel(Math.max(li - 1, 0)); })}>이 타임라인 삭제</button>
          </div>
          <span className="cx-lb">사건 목록 — 위에서 아래 순서대로 왼쪽에서 오른쪽으로 놓여요</span>
          {t.events.map((e, ei) => (
            <div className="pr-ev" key={ei}>
              <div className="cx-row">
                <b className="pr-ed-n">{ei + 1}</b>
                <KInput placeholder="날짜" value={e.date} style={{ maxWidth: 140 }} onChange={ev => { const x = ev.target.value; setEv(ei, { date: x }); }} />
                <KInput placeholder="사건 제목" value={e.title} onChange={ev => { const x = ev.target.value; setEv(ei, { title: x }); }} />
                <div className="mini-seg">
                  {([1, 2, 3] as const).map(n => (
                    <button key={n} type="button" className={e.size === n ? 'on' : ''} onClick={() => setEv(ei, { size: n })}>{['작게', '보통', '크게'][n - 1]}</button>
                  ))}
                </div>
                <button type="button" className="btn btn-ghost cx-mini" onClick={() => setTl(x => ({ events: move(x.events, ei, -1) }))}>▲</button>
                <button type="button" className="btn btn-ghost cx-mini" onClick={() => setTl(x => ({ events: move(x.events, ei, 1) }))}>▼</button>
                <button type="button" className="btn btn-ghost cx-mini" onClick={() => setTl(x => ({ events: removeAt(x.events, ei) }))}>✕</button>
              </div>
              <KInput placeholder="설명 (선택)" value={e.text} onChange={ev => { const x = ev.target.value; setEv(ei, { text: x }); }} />
            </div>
          ))}
          <div><button type="button" className="btn btn-ghost cx-mini"
            onClick={() => setTl(x => ({ events: [...x.events, { date: '', title: '', text: '', size: 2 }] }))}>＋ 사건 추가</button></div>
        </div>
      ) : <p className="hint" style={{ margin: 0 }}>타임라인이 없어요. 「＋ 타임라인 추가」를 눌러 주세요.</p>}
      {del.element}
    </div>
  );
}

function LogEditor({ logs, edit }: { logs: PairLog[]; edit: (fn: (l: PairLog[]) => PairLog[]) => void }) {
  const del = useConfirmDelete();
  const [sel, setSel] = useState(0);
  const li = Math.min(sel, Math.max(logs.length - 1, 0));
  const l: PairLog | undefined = logs[li];
  const setLg = (fn: (l: PairLog) => Partial<PairLog>) => edit(ls => ls.map((x, k) => (k === li ? { ...x, ...fn(x) } : x)));
  const txt = (label: string, value: string, set: (x: string) => Partial<PairLog>, ph?: string, wide?: boolean) => (
    <Fld label={label} wide={wide}><KInput placeholder={ph} value={value} onChange={e => { const x = e.target.value; setLg(() => set(x)); }} /></Fld>
  );
  return (
    <div className="ed-body">
      <div className="ed-chips">
        {logs.map((x, i) => <button key={x.id} type="button" className={`ed-chip${i === li ? ' on' : ''}`} onClick={() => setSel(i)}>{x.title || '(제목 없음)'}</button>)}
        <button type="button" className="ed-chip ed-chip--add"
          onClick={() => { edit(ls => [...ls, { id: `lg-${newId()}`, title: '', date: '', system: '', gm: '', players: '', desc: '', link: '', raw: '', speakers: [] }]); setSel(logs.length); }}>＋ 로그 추가</button>
      </div>
      {l ? (
        <div className="ed-card" key={l.id}>
          <div className="ed-grid">
            {txt('로그 제목 (시나리오 이름)', l.title, x => ({ title: x }))}
            {txt('날짜', l.date, x => ({ date: x }))}
            {txt('룰 / 시스템', l.system, x => ({ system: x }), '예: CoC 7th')}
            {txt('GM', l.gm, x => ({ gm: x }))}
            {txt('참가자', l.players, x => ({ players: x }), undefined, true)}
            {txt('한 줄 소개', l.desc, x => ({ desc: x }), undefined, true)}
            {txt('원본 주소 (선택)', l.link, x => ({ link: x }), 'https://...', true)}
          </div>
          <Fld label="로그 본문 — 「이름: 대사」는 말풍선, 「# 제목」은 장면 구분선, 「> 내용」은 시스템(판정·주사위), 그 외 줄은 지문">
            <KTextarea value={l.raw} style={{ minHeight: 200 }} onChange={e => { const x = e.target.value; setLg(() => ({ raw: x })); }} />
          </Fld>
          <span className="cx-lb">말하는 사람 — 프로필 이미지와 좌우 위치 (이름은 본문의 「이름:」과 똑같이 적어요)</span>
          {l.speakers.map((s, si) => (
            <div className="cx-row" key={si}>
              <KInput placeholder="이름" value={s.name} onChange={e => { const x = e.target.value; setLg(c => ({ speakers: patchAt(c.speakers, si, { name: x }) })); }} />
              <Thumb src={s.image} />
              <Upload onRefs={r => setLg(c => ({ speakers: patchAt(c.speakers, si, { image: r[0] }) }))}>이미지 올리기</Upload>
              <div className="mini-seg">
                <button type="button" className={s.side !== 'right' ? 'on' : ''} onClick={() => setLg(c => ({ speakers: patchAt(c.speakers, si, { side: 'left' as const }) }))}>왼쪽</button>
                <button type="button" className={s.side === 'right' ? 'on' : ''} onClick={() => setLg(c => ({ speakers: patchAt(c.speakers, si, { side: 'right' as const }) }))}>오른쪽</button>
              </div>
              <button type="button" className="btn btn-ghost cx-mini" onClick={() => setLg(c => ({ speakers: removeAt(c.speakers, si) }))}>✕</button>
            </div>
          ))}
          <div className="cx-row">
            <button type="button" className="btn btn-ghost cx-mini"
              onClick={() => setLg(c => ({ speakers: [...c.speakers, { name: '', image: '', side: 'left' as const }] }))}>＋ 말하는 사람 추가</button>
            <span style={{ flex: 1 }} />
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => { edit(ls => move(ls, li, -1)); setSel(Math.max(li - 1, 0)); }}>◀ 앞으로</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => { edit(ls => move(ls, li, 1)); setSel(Math.min(li + 1, logs.length - 1)); }}>뒤로 ▶</button>
            <button type="button" className="btn btn-ghost cx-mini"
              onClick={() => del.ask(`「${l.title || '이름 없는 로그'}」를 삭제할까요?`, () => { edit(ls => removeAt(ls, li)); setSel(Math.max(li - 1, 0)); })}>이 로그 삭제</button>
          </div>
        </div>
      ) : <p className="hint" style={{ margin: 0 }}>로그가 없어요. 「＋ 로그 추가」를 눌러 주세요.</p>}
      {del.element}
    </div>
  );
}

const KIND_LABEL: Record<PairTabKind, string> = { sections: '칸(표·글·이미지)', timeline: '타임라인', logs: '로그' };

function PairTabsEditor({ pair, setPair }: { pair: Pair; setPair: SetPair }) {
  const del = useConfirmDelete();
  const [sel, setSel] = useState(0);
  const ti = Math.min(sel, Math.max(pair.tabs.length - 1, 0));
  const t: PairTab | undefined = pair.tabs[ti];
  const setTab = (fn: (t: PairTab) => Partial<PairTab>) =>
    setPair(p => ({ tabs: p.tabs.map((x, k) => (k === ti ? { ...x, ...fn(x) } : x)) }));
  return (
    <div className="ed-tabsbox">
      <div className="ed-chips">
        {pair.tabs.map((x, i) => <button key={x.id} type="button" className={`ed-chip${i === ti ? ' on' : ''}`} onClick={() => setSel(i)}>{x.name || '(이름 없음)'}</button>)}
        <button type="button" className="ed-chip ed-chip--add"
          onClick={() => { setPair(p => ({ tabs: [...p.tabs, { id: `${p.id}-t${newId()}`, name: '', kind: 'sections' as const, sections: [], timelines: [], logs: [] }] })); setSel(pair.tabs.length); }}>＋ 탭 추가</button>
      </div>
      {t ? (
        <div className="ed-card" key={t.id}>
          <div className="cx-row">
            <KInput placeholder="탭 이름" value={t.name} onChange={e => { const x = e.target.value; setTab(() => ({ name: x })); }} />
            <div className="mini-seg">
              {(['sections', 'timeline', 'logs'] as const).map(k => (
                <button key={k} type="button" className={t.kind === k ? 'on' : ''} onClick={() => setTab(() => ({ kind: k }))}>{KIND_LABEL[k]}</button>
              ))}
            </div>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => { setPair(p => ({ tabs: move(p.tabs, ti, -1) })); setSel(Math.max(ti - 1, 0)); }}>◀ 앞으로</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => { setPair(p => ({ tabs: move(p.tabs, ti, 1) })); setSel(Math.min(ti + 1, pair.tabs.length - 1)); }}>뒤로 ▶</button>
            <button type="button" className="btn btn-ghost cx-mini"
              onClick={() => del.ask(`「${t.name || '이름 없는 탭'}」 탭을 삭제할까요?`, () => { setPair(p => ({ tabs: removeAt(p.tabs, ti) })); setSel(Math.max(ti - 1, 0)); }, '탭 안의 내용도 모두 사라집니다.')}>탭 삭제</button>
          </div>
          {t.kind === 'sections' && <SectionsEditor sections={t.sections} edit={fn => setTab(c => ({ sections: fn(c.sections) }))} />}
          {t.kind === 'timeline' && <TimelineEditor tls={t.timelines} edit={fn => setTab(c => ({ timelines: fn(c.timelines) }))} />}
          {t.kind === 'logs' && <LogEditor logs={t.logs} edit={fn => setTab(c => ({ logs: fn(c.logs) }))} />}
        </div>
      ) : <p className="hint" style={{ margin: 0 }}>탭이 없어요. 「＋ 탭 추가」를 눌러 주세요.</p>}
      {del.element}
    </div>
  );
}

function StandingsEditor({ pair, setPair }: { pair: Pair; setPair: SetPair }) {
  const [sel, setSel] = useState(0);
  const si = Math.min(sel, pair.standings.length - 1);
  const s = pair.standings[si];
  const setStand = (fn: (s: PairStanding) => Partial<PairStanding>) =>
    setPair(p => ({ standings: p.standings.map((x, k) => (k === si ? { ...x, ...fn(x) } : x)) }));
  return (
    <div className="ed-body">
      <div className="cx-row">
        <span className="cx-lb oc-fl">기본 높이</span>
        <KStep value={pair.standingSize ?? 800} min={300} max={1400} step={20} suffix="px" onChange={x => setPair(() => ({ standingSize: x }))} />
        <span className="cx-lb">버전이 2개 이상이면 커버의 도장을 눌러 스탠딩을 바꿔 볼 수 있어요</span>
      </div>
      <div className="ed-chips">
        {pair.standings.map((x, i) => <button key={x.id} type="button" className={`ed-chip${i === si ? ' on' : ''}`} onClick={() => setSel(i)}>{x.label || '(이름 없음)'}</button>)}
        <button type="button" className="ed-chip ed-chip--add"
          onClick={() => { setPair(p => ({ standings: [...p.standings, { id: `${p.id}-st${newId()}`, label: '', image: '' }] })); setSel(pair.standings.length); }}>＋ 버전 추가</button>
      </div>
      {s && (
        <div className="ed-card" key={s.id}>
          <div className="ed-grid">
            <Fld label="버전 이름"><KInput placeholder="예: 기본, AU" value={s.label} onChange={e => { const x = e.target.value; setStand(() => ({ label: x })); }} /></Fld>
            <Fld label="배경 글씨 (비우면 기본)"><KInput value={s.script ?? ''} onChange={e => { const x = e.target.value; setStand(() => ({ script: x })); }} /></Fld>
          </div>
          <ImageField label="스탠딩" value={s.image} onChange={x => setStand(() => ({ image: x }))} />
          <ColorField label="대표색(이 버전만)" value={s.color} onChange={x => setStand(() => ({ color: x }))} />
          <div className="cx-row">
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => { setPair(p => ({ standings: move(p.standings, si, -1) })); setSel(Math.max(si - 1, 0)); }}>◀ 앞으로</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => { setPair(p => ({ standings: move(p.standings, si, 1) })); setSel(Math.min(si + 1, pair.standings.length - 1)); }}>뒤로 ▶</button>
            {pair.standings.length > 1 && (
              <button type="button" className="btn btn-ghost cx-mini"
                onClick={() => { setPair(p => ({ standings: removeAt(p.standings, si) })); setSel(Math.max(si - 1, 0)); }}>이 버전 삭제</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PairEditor1({ pair, setPair, chars }: { pair: Pair; setPair: SetPair; chars: OcChar[] }) {
  const [sub, setSub] = useState<PSub>('basic');
  const txt = (label: string, value: string | undefined, set: (x: string) => Partial<Pair>, ph?: string) => (
    <Fld label={label}><KInput placeholder={ph} value={value ?? ''} onChange={e => { const x = e.target.value; setPair(() => set(x)); }} /></Fld>
  );
  return (
    <div className="ed-body">
      <EdTabs tabs={PSUBS} value={sub} onChange={setSub} />

      {sub === 'basic' && (
        <>
          <div className="ed-grid">
            {txt('이름', pair.name, x => ({ name: x }))}
            {txt('영문 이름', pair.en, x => ({ en: x }), '목록 카드와 배경 글씨에 쓰여요')}
            {txt('관계', pair.relation, x => ({ relation: x }), '예: 연인, 소꿉친구')}
            {txt('배경 글씨', pair.script, x => ({ script: x }), '비우면 영문 이름')}
            <Fld label="한 줄 소개" wide>
              <KTextarea value={pair.desc ?? ''} style={{ minHeight: 56 }} onChange={e => { const x = e.target.value; setPair(() => ({ desc: x })); }} />
            </Fld>
          </div>
          <div className="ed-card">
            <ImageField label="목록 이미지" value={pair.thumb} onChange={x => setPair(() => ({ thumb: x }))} />
            <ColorField label="대표색" value={pair.color} onChange={x => setPair(() => ({ color: x }))} />
          </div>
        </>
      )}

      {sub === 'members' && <MembersEditor pair={pair} setPair={setPair} chars={chars} />}
      {sub === 'stand' && <StandingsEditor pair={pair} setPair={setPair} />}

      {sub === 'deco' && (
        <div className="ed-card">
          <div className="ed-card-h"><b>동그란 도장 · 오른쪽 아래 날짜</b><span>커버 장식 — 비우면 숨겨져요</span></div>
          <div className="ed-grid">
            {txt('도장 제목', pair.stamp.title, x => ({ stamp: { ...pair.stamp, title: x } }))}
            {txt('큰 숫자', pair.date.big, x => ({ date: { ...pair.date, big: x } }), '예: 01')}
            <Fld label="도장 글 (줄바꿈 가능)">
              <KTextarea value={pair.stamp.text ?? ''} style={{ minHeight: 56 }} onChange={e => { const x = e.target.value; setPair(p => ({ stamp: { ...p.stamp, text: x } })); }} />
            </Fld>
            <div className="ed-grid" style={{ gap: 12 }}>
              {txt('필기체', pair.date.sub, x => ({ date: { ...pair.date, sub: x } }), '예: January')}
              {txt('작은 글씨', pair.date.small, x => ({ date: { ...pair.date, small: x } }), '예: 2026.01')}
            </div>
          </div>
        </div>
      )}

      {sub === 'tabs' && <PairTabsEditor pair={pair} setPair={setPair} />}
    </div>
  );
}

function PairEditor({ doc, edit, chars, onlyId, onDelete, onOpen, onAdd, onRename }: {
  doc: PairDoc; edit: Edit; chars: OcChar[]; onlyId?: string; onDelete: (id: string) => void; onOpen: (id: string) => void; onAdd: () => void;
  onRename: (cur: string, next: string) => void;
}) {
  const del = useConfirmDelete();
  const setPair = (pi: number): SetPair => fn =>
    edit(d => ({ ...d, pairs: d.pairs.map((x, k) => (k === pi ? { ...x, ...fn(x) } : x)) }));

  /* 페어 한 개만 고치는 화면 */
  if (onlyId) {
    const pi = doc.pairs.findIndex(x => x.id === onlyId);
    const p = doc.pairs[pi];
    if (!p) return <p className="hint" style={{ textAlign: 'center', padding: '40px 0' }}>페어를 찾을 수 없습니다</p>;
    return (
      <div className="panel ed">
        <div className="cx-row">
          <Thumb src={p.thumb} />
          <div className="ed-item-main"><b>{p.name || '새 페어'}</b><small>{p.id}</small></div>
          <button type="button" className="btn btn-ghost cx-mini"
            onClick={() => del.ask(`「${p.name || p.id}」 페어를 삭제할까요?`, () => onDelete(p.id))}>이 페어 삭제</button>
        </div>
        <SlugField base="/pair/" id={p.id} taken={doc.pairs.filter(x => x.id !== p.id).map(x => x.id)}
          hint="이 페어 화면의 주소예요 — 영문 소문자·숫자·하이픈만 쓸 수 있어요" onRename={n => onRename(p.id, n)} />
        <PairEditor1 pair={p} setPair={setPair(pi)} chars={chars} />
        {del.element}
      </div>
    );
  }

  /* 목록 편집 화면 */
  return (
    <div className="panel ed">
      <div className="ed-card">
        <div className="ed-card-h"><b>목록 · 커버 설정</b></div>
        <div className="ed-grid">
          <Fld label="커버 탭 이름 (아래 탭 버튼 맨 앞)">
            <KInput placeholder="Cover" value={doc.coverTab} onChange={e => { const x = e.target.value; edit(d => ({ ...d, coverTab: x })); }} />
          </Fld>
        </div>
      </div>
      <div className="ed-card">
        <div className="ed-card-h"><b>페어 {doc.pairs.length}개</b><span>순서는 ▲▼, 내용은 「편집」을 눌러 고쳐요</span></div>
        {doc.pairs.map((p, pi) => (
          <div className="ed-item" key={p.id}>
            <Thumb src={p.thumb} />
            <div className="ed-item-main"><b>{p.name || '(이름 없음)'}</b><small>{p.relation || '-'} · {p.id}</small></div>
            <button type="button" className="btn btn-dark cx-mini" onClick={() => onOpen(p.id)}>편집</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(d => ({ ...d, pairs: move(d.pairs, pi, -1) }))}>▲</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(d => ({ ...d, pairs: move(d.pairs, pi, 1) }))}>▼</button>
            <button type="button" className="btn btn-ghost cx-mini"
              onClick={() => del.ask(`「${p.name || p.id}」 페어를 삭제할까요?`, () => edit(d => ({ ...d, pairs: removeAt(d.pairs, pi) })))}>삭제</button>
          </div>
        ))}
        <div><button type="button" className="btn btn-ghost cx-mini" onClick={onAdd}>＋ 페어 추가</button></div>
      </div>
      {del.element}
    </div>
  );
}

/* ---------- 페이지 ---------- */

type Mode = { kind: 'all' } | { kind: 'one'; id: string; back: 'all' | 'view' } | null;

function PairInner() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const sp = useSearchParams();
  const params = useParams<{ id?: string }>();
  // /pair/주소 — 예전 /pair?p=주소 도 그대로 열린다
  let pid = sp.get('p') ?? '';
  if (params?.id) { try { pid = decodeURIComponent(params.id); } catch { pid = params.id; } }
  const [doc, save, loaded] = usePair();
  const [oc] = useOc();
  const [mode, setMode] = useState<Mode>(null);
  const [draft, setDraft] = useState<PairDoc>(doc);

  useEffect(() => { if (!isAdmin) setMode(null); }, [isAdmin]);

  const pair = pid ? doc.pairs.find(p => p.id === pid) : undefined;
  const clone = () => JSON.parse(JSON.stringify(doc)) as PairDoc;
  const begin = (d: PairDoc, m: Mode) => { setDraft(d); setMode(m); };
  const editAll = () => begin(clone(), { kind: 'all' });
  const editOne = (id: string) => begin(clone(), { kind: 'one', id, back: 'view' });
  /** 새 페어 — SAVE를 눌러야 실제로 생기고, CANCEL하면 없던 일이 된다 */
  const addPair = (back: 'all' | 'view') => {
    const base = mode ? draft : clone();
    const id = uniqueId('pair', base.pairs.map(x => x.id));
    const next = { ...base, pairs: [...base.pairs, blankPair(id)] };
    if (mode) { setDraft(next); setMode({ kind: 'one', id, back }); } else begin(next, { kind: 'one', id, back });
  };
  /** 페이지 주소 바꾸기 */
  const rename = (cur: string, next: string) => {
    setDraft(d => ({ ...d, pairs: d.pairs.map(p => (p.id === cur ? { ...p, id: next } : p)) }));
    setMode(m => (m && m.kind === 'one' && m.id === cur ? { ...m, id: next } : m));
  };
  const done = () => {
    const m = mode;
    save(draft);
    setMode(null);
    toast('저장되었습니다');
    if (m && m.kind === 'one' && m.back === 'view') router.push(`/pair/${encodeURIComponent(m.id)}`);
    else if (m && m.kind === 'all' && pid && !draft.pairs.some(p => p.id === pid)) router.push('/pair');
  };
  const removeOne = (id: string) => {
    const next = { ...draft, pairs: draft.pairs.filter(p => p.id !== id) };
    if (mode && mode.kind === 'one' && mode.back === 'all') { setDraft(next); setMode({ kind: 'all' }); return; }
    save(next);
    setMode(null);
    toast('삭제되었습니다');
    router.push('/pair');
  };
  const edit: Edit = fn => setDraft(prev => fn(prev));
  const backToAll = mode && mode.kind === 'one' && mode.back === 'all';

  const actions = mode && (
    <>
      {backToAll && <button className="btn btn-ghost" onClick={() => setMode({ kind: 'all' })}>← 목록 편집으로</button>}
      {mode.kind === 'all' && <button className="btn btn-ghost" onClick={() => setDraft(defaultPair())}>예시로 되돌리기</button>}
      <button className="btn btn-dark" onClick={done}>SAVE</button>
      <button className="btn btn-ghost" onClick={() => setMode(null)}>CANCEL</button>
    </>
  );

  const fit = !!pair && !mode;   // 페어 화면은 화면 높이에 딱 맞춰서 스크롤바가 생기지 않게 한다

  const profileActions = pair && (
    <>
      <NavLink className="cx-back" href="/pair" title="목록으로">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
      </NavLink>
      {isAdmin && <button className="btn btn-dark" onClick={() => editOne(pair.id)}>✎ 이 페어 수정</button>}
    </>
  );

  return (
    <section className={`page${fit ? ' cx-fit' : ''}`}>
      {/* 제목·안내 문구는 두지 않는다 — 버튼(뒤로가기·수정, 목록 편집·추가)은 왼쪽 아래 */}
      {loaded && (mode
        ? (
          <>
            <PairEditor key={mode.kind} doc={draft} edit={edit} chars={oc.chars}
              onlyId={mode.kind === 'one' ? mode.id : undefined} onDelete={removeOne} onRename={rename}
              onOpen={id => setMode({ kind: 'one', id, back: 'all' })} onAdd={() => addPair('all')} />
            <div className="ed-bar">
              <span>{mode.kind === 'one' ? '이 페어를 수정하는 중 — SAVE를 눌러야 저장돼요' : '목록을 편집하는 중 — SAVE를 눌러야 저장돼요'}</span>
              {actions}
            </div>
          </>
        )
        : pair
          ? <PairProfile key={pair.id} pair={pair} doc={doc} chars={oc.chars} actions={profileActions} />
          : (
            <>
              <PairList doc={doc} chars={oc.chars} />
              {isAdmin && (
                <div className="cx-actionrow cx-foot">
                  <button className="btn btn-dark" onClick={editAll}>✎ 목록 편집</button>
                  <button className="btn btn-ghost" onClick={() => addPair('view')}>＋ 페어 추가</button>
                </div>
              )}
            </>
          ))}
    </section>
  );
}

export default function PairPage() {
  // useSearchParams는 Suspense 경계가 필요하다 (Next App Router)
  return <Suspense fallback={<section className="page" />}><PairInner /></Suspense>;
}
