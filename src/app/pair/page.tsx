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
import { useRouter, useSearchParams } from 'next/navigation';
import './pair.css';
import { useAuth } from '@/lib/auth';
import { useOc, OcChar } from '@/lib/ocStore';
import {
  usePair, defaultPair, blankPair,
  PairDoc, Pair, PairMember, PairStanding, PairTab, PairTabKind, PairTimeline, PairEvent, PairLog, PairSpeaker,
} from '@/lib/pairStore';
import { newId } from '@/lib/postStore';
import {
  SectionsView, SectionsEditor, ImageField, ColorField, Thumb, BgBox, Pic, NavLink, RelCard, Upload,
  safeHref, themeVars, move, patchAt, removeAt, uniqueId,
} from '@/components/owner/shared';
import { KInput, KTextarea, KStep } from '@/components/ui/Kit';
import { Lightbox } from '@/components/ui/Lightbox';
import { useConfirmDelete } from '@/components/ui/Modal';
import { PageTitle, EditableDesc } from '@/components/ui/PageText';
import { useToast } from '@/components/ui/Toast';

/** 배열을 n칸으로 맞춘다 (클로즈업 이미지가 멤버 수보다 짧을 때 자리바꿈이 어긋나지 않게) */
const padTo = (a: string[], n: number): string[] => Array.from({ length: Math.max(a.length, n) }, (_, k) => a[k] ?? '');

const thumbOf = (c: OcChar) => c.thumb || c.versions[0]?.image || '';

interface MemberInfo { name: string; en: string; thumb: string; href: string }
/** 멤버 하나의 이름·이미지·이동 주소 — OC 멤버는 OC 목록에서 찾아온다 */
function memberInfo(m: PairMember, chars: OcChar[]): MemberInfo {
  if (m.oc) {
    const c = chars.find(x => x.id === m.oc);
    if (c) return { name: c.name, en: c.en ?? '', thumb: thumbOf(c), href: `/oc?c=${encodeURIComponent(c.id)}` };
    return { name: m.name || m.oc, en: m.en ?? '', thumb: m.thumb ?? '', href: '' };
  }
  return { name: m.name ?? '', en: m.en ?? '', thumb: m.thumb ?? '', href: safeHref(m.link) ?? '' };
}

/* ---------- 보기: 목록 ---------- */

function PairList({ doc, chars }: { doc: PairDoc; chars: OcChar[] }) {
  if (!doc.pairs.length) return <p className="hint" style={{ textAlign: 'center', padding: '60px 0' }}>아직 페어가 없습니다</p>;
  return (
    <div className="panel pr-grid">
      {doc.pairs.map(p => {
        const mems = p.members.map(m => memberInfo(m, chars));
        return (
          <RelCard key={p.id} href={`/pair?p=${encodeURIComponent(p.id)}`} name={p.name}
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
  const GAP = 170, PADL = 60, PADR = 170;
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
            <button key={i} type="button" className={`tl-item ${i % 2 ? 'is-down' : 'is-up'}${i === ei ? ' is-active' : ''}`}
              style={{
                left: n === 1 ? PADL : `calc(${PADL}px + (100% - ${PADL + PADR}px) * ${i / (n - 1)})`,
                '--dot': `${({ 1: 12, 2: 20, 3: 30 } as Record<number, number>)[e.size] ?? 16}px`,
                '--stick': `${34 + ((i * 37) % 46)}px`,
              } as React.CSSProperties}
              onMouseEnter={() => setEi(i)} onClick={() => setEi(i)}>
              <span className="tl-dot" />
              <span className="tl-stick" />
              <span className="tl-label">
                <strong>{pad(i + 1)}. {e.title}</strong>
                {e.date && <span>{e.date}</span>}
              </span>
            </button>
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

function PairProfile({ pair, doc, chars }: { pair: Pair; doc: PairDoc; chars: OcChar[] }) {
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
      <NavLink className="pr-back" href="/pair" title="목록으로">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
      </NavLink>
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

      <nav className="pr-nav">
        {[doc.coverTab || 'Cover', ...pair.tabs.map(x => x.name)].map((name, i) => (
          <button key={i} type="button" className={`pr-nav-btn${i === tab ? ' is-active' : ''}`} onClick={() => setTab(i)}>{name}</button>
        ))}
      </nav>
      {lb && <Lightbox srcs={lb.srcs} index={lb.i} onClose={() => setLb(null)} />}
    </div>
  );
}

/* ---------- 편집 ---------- */

type Edit = (fn: (d: PairDoc) => PairDoc) => void;
type SetPair = (fn: (p: Pair) => Partial<Pair>) => void;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="cx-row"><span className="cx-lb pr-fl">{label}</span>{children}</div>;
}

function MembersEditor({ pair, setPair, chars }: { pair: Pair; setPair: SetPair; chars: OcChar[] }) {
  const setMem = (mi: number, fn: (m: PairMember) => Partial<PairMember>) =>
    setPair(p => ({ members: p.members.map((x, k) => (k === mi ? { ...x, ...fn(x) } : x)) }));
  return (
    <>
      <p className="hint" style={{ margin: 0 }}>최대 4명. OC에서 만든 캐릭터를 눌러 고르면 이름·이미지가 자동으로 따라오고(OC를 고치면 같이 바뀌어요), 페어 화면에서 누르면 그 프로필로 이동해요. 다른 분의 캐릭터는 「직접 입력」으로 적어 주세요.</p>
      {pair.members.map((m, mi) => (
        <div className="cx-box" key={mi}>
          <div className="cx-row">
            <b className="pr-ed-n">{mi + 1}</b>
            <div className="pr-pick">
              {chars.map(c => (
                <button key={c.id} type="button" className={`pr-chip${m.oc === c.id ? ' on' : ''}`}
                  onClick={() => setMem(mi, () => ({ oc: c.id }))} title={c.id}>
                  <Thumb src={thumbOf(c)} />
                  <span>{c.name || c.id}</span>
                </button>
              ))}
              <button type="button" className={`pr-chip pr-chip--text${m.oc === undefined ? ' on' : ''}`}
                onClick={() => setMem(mi, () => ({ oc: undefined }))}>직접 입력</button>
            </div>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => setPair(p => ({ members: move(p.members, mi, -1), portraits: move(padTo(p.portraits, p.members.length), mi, -1) }))}>▲</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => setPair(p => ({ members: move(p.members, mi, 1), portraits: move(padTo(p.portraits, p.members.length), mi, 1) }))}>▼</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => setPair(p => ({ members: removeAt(p.members, mi), portraits: removeAt(p.portraits, mi) }))}>빼기</button>
          </div>
          {m.oc !== undefined && !chars.some(c => c.id === m.oc) && (
            <p className="hint" style={{ margin: 0 }}>고른 캐릭터({m.oc})가 OC 목록에 없어요(삭제됐을 수 있어요). 위에서 다시 골라 주세요.</p>
          )}
          {m.oc === undefined && (
            <>
              <Field label="이름"><KInput value={m.name ?? ''} onChange={e => { const x = e.target.value; setMem(mi, () => ({ name: x })); }} /></Field>
              <Field label="영문"><KInput value={m.en ?? ''} onChange={e => { const x = e.target.value; setMem(mi, () => ({ en: x })); }} /></Field>
              <Field label="눌렀을 때 주소"><KInput placeholder="https://... (비우면 이동 없음)" value={m.link ?? ''} onChange={e => { const x = e.target.value; setMem(mi, () => ({ link: x })); }} /></Field>
              <ImageField label="이미지" value={m.thumb} onChange={x => setMem(mi, () => ({ thumb: x }))} />
            </>
          )}
          <ImageField label="클로즈업" value={pair.portraits[mi]}
            onChange={x => setPair(p => ({ portraits: Array.from({ length: Math.max(p.portraits.length, mi + 1) }, (_, k) => (k === mi ? x : (p.portraits[k] ?? ''))) }))} />
        </div>
      ))}
      {pair.members.length < 4 && (
        <div><button type="button" className="btn btn-ghost cx-mini"
          onClick={() => setPair(p => ({ members: [...p.members, { oc: chars[0]?.id ?? '' }] }))}>＋ 멤버 추가</button></div>
      )}
    </>
  );
}

function TimelineEditor({ tls, edit }: { tls: PairTimeline[]; edit: (fn: (t: PairTimeline[]) => PairTimeline[]) => void }) {
  const del = useConfirmDelete();
  const setTl = (li: number, fn: (t: PairTimeline) => Partial<PairTimeline>) =>
    edit(ts => ts.map((x, k) => (k === li ? { ...x, ...fn(x) } : x)));
  const setEv = (li: number, ei: number, p: Partial<PairEvent>) =>
    setTl(li, t => ({ events: patchAt(t.events, ei, p) }));
  return (
    <>
      {tls.map((t, li) => (
        <div className="cx-box" key={t.id}>
          <div className="cx-row">
            <KInput placeholder="타임라인 이름 (예: 본편, AU)" value={t.name} onChange={e => { const x = e.target.value; setTl(li, () => ({ name: x })); }} />
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(ts => move(ts, li, -1))}>▲</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(ts => move(ts, li, 1))}>▼</button>
            <button type="button" className="btn btn-ghost cx-mini"
              onClick={() => del.ask(`「${t.name || '이름 없는 타임라인'}」을 삭제할까요?`, () => edit(ts => removeAt(ts, li)))}>삭제</button>
          </div>
          <Field label="설명"><KInput placeholder="(선택)" value={t.desc ?? ''} onChange={e => { const x = e.target.value; setTl(li, () => ({ desc: x })); }} /></Field>
          {t.events.map((e, ei) => (
            <div className="pr-ev" key={ei}>
              <div className="cx-row">
                <b className="pr-ed-n">{ei + 1}</b>
                <KInput placeholder="날짜" value={e.date} style={{ maxWidth: 140 }} onChange={ev => { const x = ev.target.value; setEv(li, ei, { date: x }); }} />
                <KInput placeholder="사건 제목" value={e.title} onChange={ev => { const x = ev.target.value; setEv(li, ei, { title: x }); }} />
                <div className="mini-seg">
                  {([1, 2, 3] as const).map(n => (
                    <button key={n} type="button" className={e.size === n ? 'on' : ''} onClick={() => setEv(li, ei, { size: n })}>{['작게', '보통', '크게'][n - 1]}</button>
                  ))}
                </div>
                <button type="button" className="btn btn-ghost cx-mini" onClick={() => setTl(li, x => ({ events: move(x.events, ei, -1) }))}>▲</button>
                <button type="button" className="btn btn-ghost cx-mini" onClick={() => setTl(li, x => ({ events: move(x.events, ei, 1) }))}>▼</button>
                <button type="button" className="btn btn-ghost cx-mini" onClick={() => setTl(li, x => ({ events: removeAt(x.events, ei) }))}>삭제</button>
              </div>
              <KInput placeholder="설명 (선택)" value={e.text} onChange={ev => { const x = ev.target.value; setEv(li, ei, { text: x }); }} />
            </div>
          ))}
          <div><button type="button" className="btn btn-ghost cx-mini"
            onClick={() => setTl(li, x => ({ events: [...x.events, { date: '', title: '', text: '', size: 2 }] }))}>＋ 사건 추가</button></div>
        </div>
      ))}
      <div><button type="button" className="btn btn-ghost cx-mini"
        onClick={() => edit(ts => [...ts, { id: `tl-${newId()}`, name: '', events: [] }])}>＋ 타임라인 추가</button></div>
      {del.element}
    </>
  );
}

function LogEditor({ logs, edit }: { logs: PairLog[]; edit: (fn: (l: PairLog[]) => PairLog[]) => void }) {
  const del = useConfirmDelete();
  const setLg = (li: number, fn: (l: PairLog) => Partial<PairLog>) =>
    edit(ls => ls.map((x, k) => (k === li ? { ...x, ...fn(x) } : x)));
  const txt = (li: number, label: string, value: string, set: (x: string) => Partial<PairLog>, ph?: string) => (
    <Field label={label}><KInput placeholder={ph} value={value} onChange={e => { const x = e.target.value; setLg(li, () => set(x)); }} /></Field>
  );
  return (
    <>
      {logs.map((l, li) => (
        <div className="cx-box" key={l.id}>
          <div className="cx-row">
            <KInput placeholder="로그 제목 (시나리오 이름)" value={l.title} onChange={e => { const x = e.target.value; setLg(li, () => ({ title: x })); }} />
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(ls => move(ls, li, -1))}>▲</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(ls => move(ls, li, 1))}>▼</button>
            <button type="button" className="btn btn-ghost cx-mini"
              onClick={() => del.ask(`「${l.title || '이름 없는 로그'}」를 삭제할까요?`, () => edit(ls => removeAt(ls, li)))}>삭제</button>
          </div>
          {txt(li, '날짜', l.date, x => ({ date: x }))}
          {txt(li, '룰/시스템', l.system, x => ({ system: x }), '예: CoC 7th')}
          {txt(li, 'GM', l.gm, x => ({ gm: x }))}
          {txt(li, '참가자', l.players, x => ({ players: x }))}
          {txt(li, '한 줄 소개', l.desc, x => ({ desc: x }))}
          {txt(li, '원본 주소', l.link, x => ({ link: x }), 'https://... (선택)')}
          <div className="cx-lb">로그 본문 — 「이름: 대사」는 말풍선, 「# 제목」은 장면 구분선, 「&gt; 내용」은 시스템(판정·주사위), 그 외 줄은 지문</div>
          <KTextarea value={l.raw} style={{ minHeight: 180 }} onChange={e => { const x = e.target.value; setLg(li, () => ({ raw: x })); }} />
          <div className="cx-lb">말하는 사람 (프로필 이미지·좌우 위치) — 이름은 본문의 「이름:」과 똑같이 적어요</div>
          {l.speakers.map((s, si) => (
            <div className="cx-row" key={si}>
              <KInput placeholder="이름" value={s.name} onChange={e => { const x = e.target.value; setLg(li, c => ({ speakers: patchAt(c.speakers, si, { name: x }) })); }} />
              <Thumb src={s.image} />
              <Upload onRefs={r => setLg(li, c => ({ speakers: patchAt(c.speakers, si, { image: r[0] }) }))}>이미지</Upload>
              <div className="mini-seg">
                <button type="button" className={s.side !== 'right' ? 'on' : ''} onClick={() => setLg(li, c => ({ speakers: patchAt(c.speakers, si, { side: 'left' as const }) }))}>왼쪽</button>
                <button type="button" className={s.side === 'right' ? 'on' : ''} onClick={() => setLg(li, c => ({ speakers: patchAt(c.speakers, si, { side: 'right' as const }) }))}>오른쪽</button>
              </div>
              <button type="button" className="btn btn-ghost cx-mini" onClick={() => setLg(li, c => ({ speakers: removeAt(c.speakers, si) }))}>삭제</button>
            </div>
          ))}
          <div><button type="button" className="btn btn-ghost cx-mini"
            onClick={() => setLg(li, c => ({ speakers: [...c.speakers, { name: '', image: '', side: 'left' as const }] }))}>＋ 말하는 사람 추가</button></div>
        </div>
      ))}
      <div><button type="button" className="btn btn-ghost cx-mini"
        onClick={() => edit(ls => [...ls, { id: `lg-${newId()}`, title: '', date: '', system: '', gm: '', players: '', desc: '', link: '', raw: '', speakers: [] }])}>＋ 로그 추가</button></div>
      {del.element}
    </>
  );
}

const KIND_LABEL: Record<PairTabKind, string> = { sections: '칸(표·글·이미지)', timeline: '타임라인', logs: '로그' };

function PairEditor1({ pair, setPair, chars }: { pair: Pair; setPair: SetPair; chars: OcChar[] }) {
  const del = useConfirmDelete();
  const txt = (label: string, value: string | undefined, set: (x: string) => Partial<Pair>, ph?: string) => (
    <Field label={label}><KInput placeholder={ph} value={value ?? ''} onChange={e => { const x = e.target.value; setPair(() => set(x)); }} /></Field>
  );
  const setStand = (i: number, fn: (s: PairStanding) => Partial<PairStanding>) =>
    setPair(p => ({ standings: p.standings.map((x, k) => (k === i ? { ...x, ...fn(x) } : x)) }));
  const setTab = (ti: number, fn: (t: PairTab) => Partial<PairTab>) =>
    setPair(p => ({ tabs: p.tabs.map((x, k) => (k === ti ? { ...x, ...fn(x) } : x)) }));

  return (
    <div className="pr-ed-pair">
      <p className="hint" style={{ margin: 0 }}>고유 이름: <b>{pair.id}</b> — 주소와 OC 관계 목록에 쓰여서 바꿀 수 없어요.</p>
      {txt('이름', pair.name, x => ({ name: x }))}
      {txt('영문 이름', pair.en, x => ({ en: x }), '목록 카드와 배경 글씨에 쓰여요')}
      {txt('관계', pair.relation, x => ({ relation: x }), '예: 연인, 소꿉친구')}
      <Field label="한 줄 소개"><KTextarea value={pair.desc ?? ''} style={{ minHeight: 52 }} onChange={e => { const x = e.target.value; setPair(() => ({ desc: x })); }} /></Field>
      <ImageField label="목록 이미지" value={pair.thumb} onChange={x => setPair(() => ({ thumb: x }))} />
      <ColorField label="대표색" value={pair.color} onChange={x => setPair(() => ({ color: x }))} />
      {txt('배경 글씨', pair.script, x => ({ script: x }), '비우면 영문 이름')}

      <h5 className="oc-ed-h">멤버 <small>양쪽 클로즈업에 나와요</small></h5>
      <MembersEditor pair={pair} setPair={setPair} chars={chars} />

      <h5 className="oc-ed-h">스탠딩 <small>도장을 누르면 다음 버전으로 바뀌어요</small></h5>
      <div className="cx-row">
        <span className="cx-lb pr-fl">기본 높이</span>
        <KStep value={pair.standingSize ?? 800} min={300} max={1400} step={20} suffix="px" onChange={x => setPair(() => ({ standingSize: x }))} />
      </div>
      {pair.standings.map((s, i) => (
        <div className="cx-box" key={s.id}>
          <div className="cx-row">
            <KInput placeholder="버전 이름 (예: 기본, AU)" value={s.label} onChange={e => { const x = e.target.value; setStand(i, () => ({ label: x })); }} />
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => setPair(p => ({ standings: move(p.standings, i, -1) }))}>▲</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => setPair(p => ({ standings: move(p.standings, i, 1) }))}>▼</button>
            {pair.standings.length > 1 && <button type="button" className="btn btn-ghost cx-mini" onClick={() => setPair(p => ({ standings: removeAt(p.standings, i) }))}>삭제</button>}
          </div>
          <ImageField label="스탠딩" value={s.image} onChange={x => setStand(i, () => ({ image: x }))} />
          <Field label="배경 글씨"><KInput placeholder="비우면 기본" value={s.script ?? ''} onChange={e => { const x = e.target.value; setStand(i, () => ({ script: x })); }} /></Field>
          <ColorField label="대표색(이 버전만)" value={s.color} onChange={x => setStand(i, () => ({ color: x }))} />
        </div>
      ))}
      <div><button type="button" className="btn btn-ghost cx-mini"
        onClick={() => setPair(p => ({ standings: [...p.standings, { id: `${p.id}-st${newId()}`, label: '', image: '' }] }))}>＋ 스탠딩 버전 추가</button></div>

      <h5 className="oc-ed-h">도장 · 날짜 <small>커버 장식 — 비우면 숨겨져요</small></h5>
      {txt('도장 제목', pair.stamp.title, x => ({ stamp: { ...pair.stamp, title: x } }))}
      <Field label="도장 글">
        <KTextarea value={pair.stamp.text ?? ''} style={{ minHeight: 52 }} onChange={e => { const x = e.target.value; setPair(p => ({ stamp: { ...p.stamp, text: x } })); }} />
      </Field>
      {txt('큰 숫자', pair.date.big, x => ({ date: { ...pair.date, big: x } }), '예: 01')}
      {txt('필기체', pair.date.sub, x => ({ date: { ...pair.date, sub: x } }), '예: January')}
      {txt('작은 글씨', pair.date.small, x => ({ date: { ...pair.date, small: x } }), '예: 2026.01')}

      <h5 className="oc-ed-h">탭 <small>커버 아래 버튼 — 누르면 오른쪽에 내용 칸이 열려요</small></h5>
      {pair.tabs.map((t, ti) => (
        <div className="cx-box" key={t.id}>
          <div className="cx-row">
            <KInput placeholder="탭 이름" value={t.name} onChange={e => { const x = e.target.value; setTab(ti, () => ({ name: x })); }} />
            <div className="mini-seg">
              {(['sections', 'timeline', 'logs'] as const).map(k => (
                <button key={k} type="button" className={t.kind === k ? 'on' : ''} onClick={() => setTab(ti, () => ({ kind: k }))}>{KIND_LABEL[k]}</button>
              ))}
            </div>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => setPair(p => ({ tabs: move(p.tabs, ti, -1) }))}>◀</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => setPair(p => ({ tabs: move(p.tabs, ti, 1) }))}>▶</button>
            <button type="button" className="btn btn-ghost cx-mini"
              onClick={() => del.ask(`「${t.name || '이름 없는 탭'}」 탭을 삭제할까요?`, () => setPair(p => ({ tabs: removeAt(p.tabs, ti) })), '탭 안의 내용도 모두 사라집니다.')}>탭 삭제</button>
          </div>
          {t.kind === 'sections' && <SectionsEditor sections={t.sections} edit={fn => setTab(ti, c => ({ sections: fn(c.sections) }))} />}
          {t.kind === 'timeline' && <TimelineEditor tls={t.timelines} edit={fn => setTab(ti, c => ({ timelines: fn(c.timelines) }))} />}
          {t.kind === 'logs' && <LogEditor logs={t.logs} edit={fn => setTab(ti, c => ({ logs: fn(c.logs) }))} />}
        </div>
      ))}
      <div><button type="button" className="btn btn-ghost cx-mini"
        onClick={() => setPair(p => ({ tabs: [...p.tabs, { id: `${p.id}-t${newId()}`, name: '', kind: 'sections' as const, sections: [], timelines: [], logs: [] }] }))}>＋ 탭 추가</button></div>
      {del.element}
    </div>
  );
}

function PairEditor({ doc, edit, chars, onlyId, onDelete }: { doc: PairDoc; edit: Edit; chars: OcChar[]; onlyId?: string; onDelete: (id: string) => void }) {
  const del = useConfirmDelete();
  const [openId, setOpenId] = useState<string>(doc.pairs[0]?.id ?? '');
  const setPair = (pi: number): SetPair => fn =>
    edit(d => ({ ...d, pairs: d.pairs.map((x, k) => (k === pi ? { ...x, ...fn(x) } : x)) }));

  /* 페어 한 개만 고치는 화면 (「이 페어 수정」, 「페어 추가」) */
  if (onlyId) {
    const pi = doc.pairs.findIndex(x => x.id === onlyId);
    const p = doc.pairs[pi];
    if (!p) return <p className="hint" style={{ textAlign: 'center', padding: '40px 0' }}>페어를 찾을 수 없습니다</p>;
    return (
      <div className="panel oc-ed">
        <div className="cx-row">
          <Thumb src={p.thumb} />
          <b className="oc-ed-name">{p.name || '새 페어'}</b>
          <span className="cx-lb">{p.id}</span>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn btn-ghost cx-mini"
            onClick={() => del.ask(`「${p.name || p.id}」 페어를 삭제할까요?`, () => onDelete(p.id))}>이 페어 삭제</button>
        </div>
        <PairEditor1 pair={p} setPair={setPair(pi)} chars={chars} />
        <p className="hint" style={{ margin: 0 }}>SAVE를 눌러야 저장돼요. 이미지는 올리는 즉시 저장소에 올라가요.</p>
        {del.element}
      </div>
    );
  }

  return (
    <div className="panel oc-ed">
      <div className="cx-row">
        <span className="cx-lb pr-fl">첫 탭 이름</span>
        <KInput placeholder="Cover" value={doc.coverTab} style={{ maxWidth: 200 }} onChange={e => { const x = e.target.value; edit(d => ({ ...d, coverTab: x })); }} />
      </div>
      {doc.pairs.map((p, pi) => (
        <div className="cx-box" key={p.id}>
          <div className="cx-row">
            <Thumb src={p.thumb} />
            <b className="oc-ed-name">{p.name || '(이름 없음)'}</b>
            <span className="cx-lb">{p.id}</span>
            <span style={{ flex: 1 }} />
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => setOpenId(openId === p.id ? '' : p.id)}>{openId === p.id ? '접기' : '편집'}</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(d => ({ ...d, pairs: move(d.pairs, pi, -1) }))}>▲</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(d => ({ ...d, pairs: move(d.pairs, pi, 1) }))}>▼</button>
            <button type="button" className="btn btn-ghost cx-mini"
              onClick={() => del.ask(`「${p.name || p.id}」 페어를 삭제할까요?`, () => edit(d => ({ ...d, pairs: removeAt(d.pairs, pi) })))}>삭제</button>
          </div>
          {openId === p.id && <PairEditor1 pair={p} setPair={setPair(pi)} chars={chars} />}
        </div>
      ))}
      <div><button type="button" className="btn btn-ghost cx-mini"
        onClick={() => {
          const id = uniqueId('pair', doc.pairs.map(x => x.id));
          setOpenId(id);
          edit(d => ({ ...d, pairs: [...d.pairs, blankPair(id)] }));
        }}>＋ 페어 추가</button></div>
      <p className="hint" style={{ margin: 0 }}>SAVE를 눌러야 저장돼요. 이미지는 올리는 즉시 저장소에 올라가고, 어디에도 쓰이지 않으면 환경설정의 이미지 정리에서 지울 수 있어요.</p>
      {del.element}
    </div>
  );
}

/* ---------- 페이지 ---------- */

type Mode = { kind: 'all' } | { kind: 'one'; id: string } | null;

function PairInner() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const sp = useSearchParams();
  const pid = sp.get('p') ?? '';
  const [doc, save, loaded] = usePair();
  const [oc] = useOc();
  const [mode, setMode] = useState<Mode>(null);
  const [draft, setDraft] = useState<PairDoc>(doc);

  useEffect(() => { if (!isAdmin) setMode(null); }, [isAdmin]);

  const pair = pid ? doc.pairs.find(p => p.id === pid) : undefined;
  const clone = () => JSON.parse(JSON.stringify(doc)) as PairDoc;
  const editAll = () => { setDraft(clone()); setMode({ kind: 'all' }); };
  const editOne = (id: string) => { setDraft(clone()); setMode({ kind: 'one', id }); };
  /** 새 페어 — SAVE를 눌러야 실제로 생기고, CANCEL하면 없던 일이 된다 */
  const addOne = () => {
    const d = clone();
    const id = uniqueId('pair', d.pairs.map(x => x.id));
    d.pairs.push(blankPair(id));
    setDraft(d);
    setMode({ kind: 'one', id });
  };
  const done = () => {
    const m = mode;
    save(draft);
    setMode(null);
    toast('저장되었습니다');
    if (m && m.kind === 'one') router.push(`/pair?p=${encodeURIComponent(m.id)}`);
  };
  const removeOne = (id: string) => {
    save({ ...draft, pairs: draft.pairs.filter(p => p.id !== id) });
    setMode(null);
    toast('삭제되었습니다');
    router.push('/pair');
  };
  const edit: Edit = fn => setDraft(prev => fn(prev));

  return (
    <section className="page">
      <div className="page-head">
        <PageTitle>PAIR</PageTitle>
        <EditableDesc k="pair-desc" def="Couples & Pairs" />
        {isAdmin && (
          <div className="head-actions">
            {mode ? (
              <>
                {mode.kind === 'all' && <button className="btn btn-ghost" onClick={() => setDraft(defaultPair())}>예시로 되돌리기</button>}
                <button className="btn btn-dark" onClick={done}>SAVE</button>
                <button className="btn btn-ghost" onClick={() => setMode(null)}>CANCEL</button>
              </>
            ) : pair ? (
              <button className="btn btn-dark" onClick={() => editOne(pair.id)}>✎ 이 페어 수정</button>
            ) : (
              <>
                <button className="btn btn-ghost" onClick={addOne}>＋ 페어 추가</button>
                <button className="btn btn-dark" onClick={editAll}>✎ 목록 편집</button>
              </>
            )}
          </div>
        )}
      </div>

      {loaded && (mode
        ? <PairEditor key={mode.kind === 'one' ? mode.id : 'all'} doc={draft} edit={edit} chars={oc.chars}
          onlyId={mode.kind === 'one' ? mode.id : undefined} onDelete={removeOne} />
        : pair ? <PairProfile key={pair.id} pair={pair} doc={doc} chars={oc.chars} /> : <PairList doc={doc} chars={oc.chars} />)}
    </section>
  );
}

export default function PairPage() {
  // useSearchParams는 Suspense 경계가 필요하다 (Next App Router)
  return <Suspense fallback={<section className="page" />}><PairInner /></Suspense>;
}
