'use client';
/**
 * OC · Pair 페이지가 함께 쓰는 부품 — 칸(표·글·이미지) 보기/편집, 이미지 올리기, 색 고르기.
 * 색은 전부 --cx-* 변수를 따른다: 캐릭터 대표색이 있으면 그 색으로, 없으면 사이트 테마 색으로.
 */
import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import './shared.css';
import { useBlobUrl, putBlob } from '@/lib/blobStore';
import type { OwnerSection } from '@/lib/ownerStore';
import { newId } from '@/lib/postStore';
import { isValidSlug, slugify } from '@/lib/link';
import { KInput, KTextarea, KStep } from '@/components/ui/Kit';
import { useConfirmDelete } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

/* ---------- 작은 도구 ---------- */

/** 링크 주소 정리 — http(s)·mailto만 통과, 스킴이 없으면 https를 붙이고, javascript: 같은 것은 버린다 */
export function safeHref(raw?: string): string | null {
  const u = (raw ?? '').trim();
  if (!u) return null;
  if (/^(https?:|mailto:)/i.test(u)) return u;
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return null;
  return `https://${u.replace(/^\/+/, '')}`;
}

export const move = <T,>(arr: T[], i: number, d: number): T[] => {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const a = arr.slice();
  [a[i], a[j]] = [a[j], a[i]];
  return a;
};
export const patchAt = <T,>(arr: T[], i: number, p: Partial<T>): T[] => arr.map((x, k) => (k === i ? { ...x, ...p } : x));
export const removeAt = <T,>(arr: T[], i: number): T[] => arr.filter((_, k) => k !== i);

/** 캐릭터 대표색 하나로 화면 전체 색(제목·글자·선·바탕)을 만든다 — 색이 없으면 빈 객체(=사이트 테마 색) */
export function themeVars(color?: string): React.CSSProperties {
  const c = (color ?? '').trim();
  if (!/^#[0-9a-f]{3,8}$/i.test(c)) return {};
  return {
    '--cx-accent': c,
    '--cx-title': `color-mix(in srgb, ${c} 55%, #111)`,
    '--cx-ink': `color-mix(in srgb, ${c} 18%, #1c1c1f)`,
    '--cx-sub': `color-mix(in srgb, ${c} 45%, #777)`,
    '--cx-line': `color-mix(in srgb, ${c} 24%, #fff)`,
    '--cx-soft': `color-mix(in srgb, ${c} 9%, #fff)`,
    '--cx-card': '#fff',
    '--cx-bg': `color-mix(in srgb, ${c} 5%, #fff)`,
  } as React.CSSProperties;
}

/** 맨바닥(블록 없는) 프로필 — 캐릭터 대표색은 강조색만 쓰고, 글자·선 색은 페이지 테마를 따른다 (어두운 테마에서도 읽히게) */
export function accentVars(color?: string): React.CSSProperties {
  const c = (color ?? '').trim();
  return /^#[0-9a-f]{3,8}$/i.test(c) ? ({ '--cx-accent': c } as React.CSSProperties) : {};
}

function parseRgb(v: string): [number, number, number] | null {
  const t = v.trim();
  let m = t.match(/^#([0-9a-f]{3,8})$/i);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split('').map(x => x + x).join('');
    if (h.length < 6) return null;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  m = t.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** 페이지 바탕이 밝은지 — 페이지 글자색(--page-title)이 어두우면 밝은 바탕이다.
 *  흰 배경 이미지를 「곱하기」로 바탕에 얹는 처리는 밝은 바탕에서만 자연스럽고, 어두운 바탕에서는 그림이 까맣게 눌리므로 쓰지 않는다 */
export function usePageIsLight(): boolean {
  const [light, setLight] = useState(false);
  useEffect(() => {
    const read = () => {
      const rgb = parseRgb(getComputedStyle(document.documentElement).getPropertyValue('--page-title'));
      setLight(rgb ? (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) < 128 : false);
    };
    read();
    // 환경설정에서 테마를 바꾸면 따라간다
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true });
    mo.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => mo.disconnect();
  }, []);
  return light;
}

export function bgUrl(url?: string | null): React.CSSProperties | undefined {
  return url ? { backgroundImage: `url("${url.replace(/"/g, '%22')}")` } : undefined;
}

/** 참조(서버 URL 등)를 받아 배경 이미지로 깔아 주는 상자 */
export function BgBox({ src, className, children, style }: {
  src?: string; className?: string; children?: React.ReactNode; style?: React.CSSProperties;
}) {
  const url = useBlobUrl(src);
  return <span className={`${className ?? ''}${url ? '' : ' is-empty'}`} style={{ ...bgUrl(url), ...style }}>{children}</span>;
}

/** <img>로 보이는 참조 이미지 (없으면 아무것도 그리지 않는다) */
export function Pic({ src, alt, className }: { src?: string; alt?: string; className?: string }) {
  const url = useBlobUrl(src);
  if (!url) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={className} src={url} alt={alt ?? ''} />;
}

/** 같은 사이트 안 이동 링크 — 새 탭 열기·복사는 일반 링크처럼, 그냥 누르면 라우터로 이동 */
export function NavLink({ href, className, title, children }: {
  href: string; className?: string; title?: string; children: React.ReactNode;
}) {
  const router = useRouter();
  return (
    <a href={href} className={className} title={title}
      onClick={e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        router.push(href);
      }}>{children}</a>
  );
}

/** id 만들기 — 이미 쓰는 것과 겹치지 않는 가장 작은 번호 (char1, char2, …) */
export function uniqueId(prefix: string, used: string[]): string {
  let n = used.length + 1;
  while (used.includes(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

/** 세로로 긴 이미지 + 아래쪽 이름 카드 (관계 목록·페어 목록 공통) */
export function RelCard({ href, thumb, label, name, sub }: { href?: string; thumb?: string; label?: string; name: string; sub?: string }) {
  const inner = (
    <>
      <BgBox src={thumb} className="rel-img" />
      <span className="rel-shade" />
      {label && <span className="rel-label">{label}</span>}
      <span className="rel-text">
        <strong>{name}</strong>
        {sub && <span>{sub}</span>}
      </span>
    </>
  );
  const cls = `rel-card${thumb ? '' : ' is-plain'}`;
  return href ? <NavLink className={cls} href={href}>{inner}</NavLink> : <div className={cls}>{inner}</div>;
}

/** 관계 카드 묶음 — 제목 + 가로로 늘어선 카드들 (OC · TRPG 캐릭터 관계 탭) */
export function RelGroup({ title, children, count }: { title: string; children: React.ReactNode; count: number }) {
  return (
    <div className="rel-group">
      <p className="rel-group-title"><span>{title}</span><i>{count}</i></p>
      <div className="rel-row">{children}</div>
    </div>
  );
}

/** 프로필 화면 왼쪽 바깥의 둥근 버튼 줄 — 뒤로가기(←) · 수정(연필) · 삭제 */
export function BackBtn({ href }: { href: string }) {
  return (
    <NavLink className="cx-ibtn" href={href} title="목록으로">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
    </NavLink>
  );
}
export function IconBtn({ title, onClick, children }: { title: string; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" className="cx-ibtn" title={title} aria-label={title} onClick={onClick}>{children}</button>;
}

/* ---------- 보기: 칸(표·글·이미지) ---------- */

function GalThumb({ src, onClick }: { src: string; onClick: () => void }) {
  const url = useBlobUrl(src);
  return (
    <button type="button" className="cx-gal-item" onClick={onClick}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img src={url} alt="" loading="lazy" /> : <span className="ph" />}
    </button>
  );
}

export function SectionsView({ sections, onOpen }: {
  sections: OwnerSection[]; onOpen: (srcs: string[], i: number) => void;
}) {
  return (
    <>
      {sections.map(s => {
        const hasHead = !!(s.title || s.en);
        return (
          <section className={`cx-sec${hasHead ? '' : ' plain'}`} key={s.id}>
            {hasHead && (
              <div className="cx-sec-head">
                <h3>{s.title}</h3>
                {s.en && <span>{s.en}</span>}
              </div>
            )}
            {s.rows.length > 0 && (
              <dl className="cx-rows">
                {s.rows.map((r, i) => (
                  <React.Fragment key={i}><dt>{r[0]}</dt><dd>{r[1]}</dd></React.Fragment>
                ))}
              </dl>
            )}
            {s.text && <p className="cx-text">{s.text}</p>}
            {s.images.length > 0 && (
              <div className="cx-gal" style={{ '--cols': s.columns || 3 } as React.CSSProperties}>
                {s.images.map((im, i) => <GalThumb key={`${im}-${i}`} src={im} onClick={() => onOpen(s.images, i)} />)}
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}

/* ---------- 편집 부품 ---------- */

/** 이미지 넣기 — 「올리기」(내 파일) 또는 「주소로 넣기」(다른 곳의 이미지 주소 붙여넣기). 넣은 뒤 참조를 돌려준다 */
export function Upload({ multiple, onRefs, children }: {
  multiple?: boolean; onRefs: (refs: string[]) => void; children: React.ReactNode;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const [urlOpen, setUrlOpen] = useState(false);
  const [text, setText] = useState('');

  const addUrls = () => {
    const urls = text.split(/\s+/).map(x => x.trim()).filter(Boolean);
    if (!urls.length) return;
    if (urls.some(u => !/^https?:\/\/\S+$/i.test(u))) { toast('주소는 http:// 또는 https:// 로 시작해야 해요'); return; }
    onRefs(multiple ? urls : [urls[0]]);
    setText('');
    setUrlOpen(false);
  };

  return (
    <>
      <input ref={ref} type="file" accept="image/*" multiple={multiple} style={{ display: 'none' }}
        onChange={async e => {
          const files: File[] = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (!files.length) return;
          try {
            const refs: string[] = [];
            for (const f of files) refs.push(await putBlob(f));
            onRefs(refs);
          } catch {
            toast('이미지를 올리지 못했습니다');
          }
        }} />
      <button type="button" className="btn btn-ghost cx-mini" onClick={() => ref.current?.click()}>{children}</button>
      <button type="button" className={`btn btn-ghost cx-mini${urlOpen ? ' is-on' : ''}`} onClick={() => setUrlOpen(o => !o)}>주소로 넣기</button>
      {urlOpen && (
        <span className="cx-urlbox">
          {multiple
            ? <KTextarea placeholder={'이미지 주소(https://...)를 붙여넣어 주세요 — 여러 장은 줄마다 하나씩'} value={text} style={{ minHeight: 56 }}
              onChange={e => setText(e.target.value)} />
            : <KInput placeholder="이미지 주소(https://...)를 붙여넣어 주세요" value={text}
              onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addUrls(); }} />}
          <span className="cx-row">
            <button type="button" className="btn btn-dark cx-mini" onClick={addUrls}>넣기</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => { setUrlOpen(false); setText(''); }}>닫기</button>
            <span className="cx-lb">다른 사이트의 이미지는 그쪽에서 지우거나 막으면 안 보일 수 있어요. 오래 둘 그림은 「올리기」를 추천해요.</span>
          </span>
        </span>
      )}
    </>
  );
}

export function Thumb({ src }: { src?: string }) {
  const url = useBlobUrl(src);
  return (
    <span className="cx-thumb">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img src={url} alt="" /> : null}
    </span>
  );
}

/** 사진 하나 올리기/지우기 한 줄 */
export function ImageField({ label, value, onChange }: { label: string; value?: string; onChange: (v: string) => void }) {
  return (
    <div className="cx-row">
      <span className="cx-lb">{label}</span>
      <Thumb src={value} />
      <Upload onRefs={r => onChange(r[0])}>올리기</Upload>
      {value && <button type="button" className="btn btn-ghost cx-mini" onClick={() => onChange('')}>지우기</button>}
    </div>
  );
}

/** 색 고르기 — 비우면 사이트 테마 색을 쓴다 */
export function ColorField({ label, value, onChange }: { label: string; value?: string; onChange: (v: string) => void }) {
  const ok = /^#[0-9a-f]{6}$/i.test(value ?? '');
  return (
    <div className="cx-row">
      <span className="cx-lb">{label}</span>
      <input type="color" className="cx-color" value={ok ? (value as string) : '#888888'} onChange={e => onChange(e.target.value)} />
      <span className="cx-lb">{ok ? value : '(기본 색)'}</span>
      {ok && <button type="button" className="btn btn-ghost cx-mini" onClick={() => onChange('')}>기본 색으로</button>}
    </div>
  );
}

type Edit<T> = (fn: (v: T) => T) => void;

/** 페이지 주소(예: /oc/주소) 바꾸기 — 영문 소문자·숫자·하이픈 1~40자, 같은 종류끼리 겹치면 안 된다 */
export function SlugField({ base, id, taken, hint, onRename }: {
  base: string; id: string; taken: string[]; hint?: string; onRename: (next: string) => void;
}) {
  const toast = useToast();
  const [v, setV] = useState(id);
  const same = v === id;
  const apply = () => {
    if (!v) { toast('주소를 입력해 주세요'); return; }
    if (!isValidSlug(v)) { toast('주소는 영문 소문자·숫자·하이픈만 쓸 수 있습니다 (1~40자)'); return; }
    if (taken.includes(v)) { toast('이미 사용 중인 주소입니다 — 다른 주소를 입력해 주세요'); return; }
    onRename(v);
    toast('주소가 바뀌었습니다 — SAVE를 눌러야 저장돼요');
  };
  return (
    <div className="ed-card">
      <div className="ed-card-h"><b>페이지 주소</b><span>{hint ?? '이 화면의 주소예요 — 영문 소문자·숫자·하이픈만 쓸 수 있어요'}</span></div>
      <div className="cx-row">
        <span className="cx-lb">{base}</span>
        <KInput value={v} placeholder={id} onChange={e => setV(slugify(e.target.value))} onKeyDown={e => { if (e.key === 'Enter') apply(); }} />
        <button type="button" className="btn btn-dark cx-mini" disabled={same} onClick={apply}>주소 바꾸기</button>
      </div>
      {v && !same && taken.includes(v) && <p className="hint" style={{ margin: 0, color: 'var(--accent)' }}>이미 사용 중인 주소입니다</p>}
    </div>
  );
}

/** 라벨이 위에 붙는 입력 칸 — .ed-grid(2열) 안에서 쓴다. wide면 두 칸을 다 쓴다 */
export function Fld({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return <div className={`ed-f${wide ? ' wide' : ''}`}><span className="cx-lb">{label}</span>{children}</div>;
}

/** 편집 화면 위쪽의 구역 탭 — 한 번에 한 구역만 보여 줘서 스크롤이 짧아진다 */
export function EdTabs<K extends string>({ tabs, value, onChange }: {
  tabs: { key: K; label: string }[]; value: K; onChange: (k: K) => void;
}) {
  return (
    <div className="ed-tabs">
      {tabs.map(t => (
        <button key={t.key} type="button" className={`ed-tab${t.key === value ? ' on' : ''}`} onClick={() => onChange(t.key)}>{t.label}</button>
      ))}
    </div>
  );
}

export function SectionsEditor({ sections, edit }: { sections: OwnerSection[]; edit: Edit<OwnerSection[]> }) {
  const del = useConfirmDelete();
  const [shut, setShut] = useState<string[]>([]);
  const toggle = (id: string) => setShut(a => (a.includes(id) ? a.filter(x => x !== id) : [...a, id]));
  const setSec = (si: number, fn: (s: OwnerSection) => Partial<OwnerSection>) =>
    edit(ss => ss.map((x, k) => (k === si ? { ...x, ...fn(x) } : x)));

  return (
    <div className="ed-secs">
      {sections.map((s, si) => {
        const closed = shut.includes(s.id);
        return (
          <div className="ed-sec" key={s.id}>
            <div className="ed-sec-head">
              <button type="button" className="ed-fold" title={closed ? '펼치기' : '접기'} onClick={() => toggle(s.id)}>{closed ? '▸' : '▾'}</button>
              <KInput placeholder="칸 제목 (비우면 제목 바가 없어요)" value={s.title}
                onChange={e => { const v = e.target.value; setSec(si, () => ({ title: v })); }} />
              <KInput placeholder="영문 (예: PROFILE)" value={s.en ?? ''} style={{ maxWidth: 170 }}
                onChange={e => { const v = e.target.value; setSec(si, () => ({ en: v })); }} />
              <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(ss => move(ss, si, -1))}>▲</button>
              <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(ss => move(ss, si, 1))}>▼</button>
              <button type="button" className="btn btn-ghost cx-mini"
                onClick={() => del.ask(`「${s.title || '이름 없는 칸'}」 칸을 삭제할까요?`, () => edit(ss => removeAt(ss, si)))}>삭제</button>
            </div>
            {!closed && (
              <div className="ed-sec-body">
                <div className="ed-two">
                  <div className="ed-col">
                    <span className="cx-lb">표 (항목 — 내용)</span>
                    {s.rows.map((r, ri) => (
                      <div className="cx-row" key={ri}>
                        <KInput placeholder="항목" value={r[0]} style={{ maxWidth: 130 }}
                          onChange={e => { const v = e.target.value; setSec(si, cur => ({ rows: cur.rows.map((x, k) => (k === ri ? [v, x[1]] : x)) as [string, string][] })); }} />
                        <KInput placeholder="내용" value={r[1]}
                          onChange={e => { const v = e.target.value; setSec(si, cur => ({ rows: cur.rows.map((x, k) => (k === ri ? [x[0], v] : x)) as [string, string][] })); }} />
                        <button type="button" className="btn btn-ghost cx-mini" onClick={() => setSec(si, cur => ({ rows: removeAt(cur.rows, ri) }))}>✕</button>
                      </div>
                    ))}
                    <div><button type="button" className="btn btn-ghost cx-mini"
                      onClick={() => setSec(si, cur => ({ rows: [...cur.rows, ['', ''] as [string, string]] }))}>＋ 줄 추가</button></div>
                  </div>
                  <div className="ed-col">
                    <span className="cx-lb">글</span>
                    <KTextarea placeholder="글 내용 — 줄바꿈 가능" value={s.text ?? ''} style={{ minHeight: 96 }}
                      onChange={e => { const v = e.target.value; setSec(si, () => ({ text: v })); }} />
                  </div>
                </div>
                <div className="ed-col">
                  <span className="cx-lb">이미지</span>
                  <div className="cx-row">
                    {s.images.map((im, ii) => (
                      <span className="cx-imgwrap" key={`${im}-${ii}`}>
                        <Thumb src={im} />
                        <button type="button" className="cx-x" title="빼기" onClick={() => setSec(si, cur => ({ images: removeAt(cur.images, ii) }))}>✕</button>
                      </span>
                    ))}
                    <Upload multiple onRefs={r => setSec(si, cur => ({ images: [...cur.images, ...r] }))}>＋ 이미지 올리기</Upload>
                    <span className="cx-lb">한 줄에</span>
                    <KStep value={s.columns || 3} min={1} max={6} suffix="장" onChange={v => setSec(si, () => ({ columns: v }))} />
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}
      <div><button type="button" className="btn btn-ghost cx-mini"
        onClick={() => edit(ss => [...ss, { id: `sec-${newId()}`, title: '', en: '', rows: [], text: '', images: [] }])}>＋ 칸 추가</button></div>
      {del.element}
    </div>
  );
}

export interface TabLike { id: string; name: string; auto?: boolean; sections: OwnerSection[] }

/** 탭 목록 편집 — 위쪽 칩으로 탭을 고르고, 고른 탭 하나만 아래에 펼쳐 편집한다.
 *  withAuto면 「관계 탭」 체크가 생기고, 체크된 탭 안에는 extra(관계 편집 등)가 나온다 */
export function TabsEditor<T extends TabLike>({ tabs, edit, make, withAuto, autoLabel, extra }: {
  tabs: T[]; edit: Edit<T[]>; make: () => T; withAuto?: boolean; autoLabel?: string; extra?: (t: T) => React.ReactNode;
}) {
  const del = useConfirmDelete();
  const [sel, setSel] = useState(0);
  const ti = Math.min(sel, Math.max(tabs.length - 1, 0));
  const t: T | undefined = tabs[ti];
  const setTab = (fn: (t: T) => Partial<T>) => edit(ts => ts.map((x, k) => (k === ti ? { ...x, ...fn(x) } : x)));

  return (
    <div className="ed-tabsbox">
      <div className="ed-chips">
        {tabs.map((x, i) => (
          <button key={x.id} type="button" className={`ed-chip${i === ti ? ' on' : ''}`} onClick={() => setSel(i)}>{x.name || '(이름 없음)'}</button>
        ))}
        <button type="button" className="ed-chip ed-chip--add" onClick={() => { edit(ts => [...ts, make()]); setSel(tabs.length); }}>＋ 탭 추가</button>
      </div>
      {t ? (
        <div className="ed-card" key={t.id}>
          <div className="cx-row">
            <KInput placeholder="탭 이름 (예: 프로필)" value={t.name}
              onChange={e => { const v = e.target.value; setTab(() => ({ name: v }) as unknown as Partial<T>); }} />
            {withAuto && (
              <label className="cx-chk">
                <input type="checkbox" checked={!!t.auto} onChange={e => { const v = e.target.checked; setTab(() => ({ auto: v }) as unknown as Partial<T>); }} />
                {autoLabel ?? '관계 탭'}
              </label>
            )}
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => { edit(ts => move(ts, ti, -1)); setSel(Math.max(ti - 1, 0)); }}>◀ 앞으로</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => { edit(ts => move(ts, ti, 1)); setSel(Math.min(ti + 1, tabs.length - 1)); }}>뒤로 ▶</button>
            <button type="button" className="btn btn-ghost cx-mini"
              onClick={() => del.ask(`「${t.name || '이름 없는 탭'}」 탭을 삭제할까요?`, () => { edit(ts => removeAt(ts, ti)); setSel(Math.max(ti - 1, 0)); }, '탭 안의 내용도 모두 사라집니다.')}>탭 삭제</button>
          </div>
          {t.auto && extra && extra(t)}
          <SectionsEditor sections={t.sections}
            edit={fn => edit(ts => ts.map((x, k) => (k === ti ? { ...x, sections: fn(x.sections) } : x)))} />
        </div>
      ) : (
        <p className="hint" style={{ margin: 0 }}>탭이 없어요. 「＋ 탭 추가」를 눌러 주세요.</p>
      )}
      {del.element}
    </div>
  );
}
