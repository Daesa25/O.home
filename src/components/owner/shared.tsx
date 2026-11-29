'use client';
/**
 * OC · Pair 페이지가 함께 쓰는 부품 — 칸(표·글·이미지) 보기/편집, 이미지 올리기, 색 고르기.
 * 색은 전부 --cx-* 변수를 따른다: 캐릭터 대표색이 있으면 그 색으로, 없으면 사이트 테마 색으로.
 */
import React, { useRef } from 'react';
import { useRouter } from 'next/navigation';
import './shared.css';
import { useBlobUrl, putBlob } from '@/lib/blobStore';
import type { OwnerSection } from '@/lib/ownerStore';
import { newId } from '@/lib/postStore';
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
  return href ? <NavLink className="rel-card" href={href}>{inner}</NavLink> : <div className="rel-card">{inner}</div>;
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

/** 이미지 올리기 버튼 — 올린 뒤 참조를 돌려준다 */
export function Upload({ multiple, onRefs, children }: {
  multiple?: boolean; onRefs: (refs: string[]) => void; children: React.ReactNode;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const toast = useToast();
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

export function SectionsEditor({ sections, edit }: { sections: OwnerSection[]; edit: Edit<OwnerSection[]> }) {
  const del = useConfirmDelete();
  const setSec = (si: number, fn: (s: OwnerSection) => Partial<OwnerSection>) =>
    edit(ss => ss.map((x, k) => (k === si ? { ...x, ...fn(x) } : x)));

  return (
    <>
      {sections.map((s, si) => (
        <div className="cx-box" key={s.id}>
          <div className="cx-row">
            <KInput placeholder="제목 (비우면 제목 바가 없어요)" value={s.title}
              onChange={e => { const v = e.target.value; setSec(si, () => ({ title: v })); }} />
            <KInput placeholder="영문 (예: PROFILE)" value={s.en ?? ''} style={{ maxWidth: 160 }}
              onChange={e => { const v = e.target.value; setSec(si, () => ({ en: v })); }} />
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(ss => move(ss, si, -1))}>▲</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(ss => move(ss, si, 1))}>▼</button>
            <button type="button" className="btn btn-ghost cx-mini"
              onClick={() => del.ask(`「${s.title || '이름 없는 칸'}」 칸을 삭제할까요?`, () => edit(ss => removeAt(ss, si)))}>칸 삭제</button>
          </div>

          <div className="cx-lb">표 (항목 — 내용)</div>
          {s.rows.map((r, ri) => (
            <div className="cx-row" key={ri}>
              <KInput placeholder="항목" value={r[0]} style={{ maxWidth: 160 }}
                onChange={e => { const v = e.target.value; setSec(si, cur => ({ rows: cur.rows.map((x, k) => (k === ri ? [v, x[1]] : x)) as [string, string][] })); }} />
              <KInput placeholder="내용" value={r[1]}
                onChange={e => { const v = e.target.value; setSec(si, cur => ({ rows: cur.rows.map((x, k) => (k === ri ? [x[0], v] : x)) as [string, string][] })); }} />
              <button type="button" className="btn btn-ghost cx-mini" onClick={() => setSec(si, cur => ({ rows: removeAt(cur.rows, ri) }))}>삭제</button>
            </div>
          ))}
          <div><button type="button" className="btn btn-ghost cx-mini"
            onClick={() => setSec(si, cur => ({ rows: [...cur.rows, ['', ''] as [string, string]] }))}>＋ 표에 줄 추가</button></div>

          <div className="cx-lb">글</div>
          <KTextarea placeholder="글 내용 — 줄바꿈 가능" value={s.text ?? ''} style={{ minHeight: 64 }}
            onChange={e => { const v = e.target.value; setSec(si, () => ({ text: v })); }} />

          <div className="cx-lb">이미지</div>
          <div className="cx-row">
            {s.images.map((im, ii) => (
              <span className="cx-imgwrap" key={`${im}-${ii}`}>
                <Thumb src={im} />
                <button type="button" className="cx-x" title="빼기" onClick={() => setSec(si, cur => ({ images: removeAt(cur.images, ii) }))}>✕</button>
              </span>
            ))}
            <Upload multiple onRefs={r => setSec(si, cur => ({ images: [...cur.images, ...r] }))}>＋ 이미지 추가</Upload>
            <span className="cx-lb">한 줄에</span>
            <KStep value={s.columns || 3} min={1} max={6} suffix="장" onChange={v => setSec(si, () => ({ columns: v }))} />
          </div>
        </div>
      ))}
      <div><button type="button" className="btn btn-ghost cx-mini"
        onClick={() => edit(ss => [...ss, { id: `sec-${newId()}`, title: '', en: '', rows: [], text: '', images: [] }])}>＋ 칸 추가</button></div>
      {del.element}
    </>
  );
}

export interface TabLike { id: string; name: string; auto?: boolean; sections: OwnerSection[] }

/** 탭 목록 편집 — 탭 이름·순서·삭제 + 각 탭 안의 칸. withAuto면 「관계 자동 목록」 체크가 생긴다 */
export function TabsEditor<T extends TabLike>({ tabs, edit, make, withAuto }: {
  tabs: T[]; edit: Edit<T[]>; make: () => T; withAuto?: boolean;
}) {
  const del = useConfirmDelete();
  const setTab = (ti: number, fn: (t: T) => Partial<T>) =>
    edit(ts => ts.map((x, k) => (k === ti ? { ...x, ...fn(x) } : x)));
  return (
    <>
      {tabs.map((t, ti) => (
        <div className="cx-box" key={t.id}>
          <div className="cx-row">
            <KInput placeholder="탭 이름 (예: 프로필)" value={t.name}
              onChange={e => { const v = e.target.value; setTab(ti, () => ({ name: v }) as unknown as Partial<T>); }} />
            {withAuto && (
              <label className="cx-chk">
                <input type="checkbox" checked={!!t.auto} onChange={e => { const v = e.target.checked; setTab(ti, () => ({ auto: v }) as unknown as Partial<T>); }} />
                관계 자동 목록
              </label>
            )}
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(ts => move(ts, ti, -1))}>◀</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(ts => move(ts, ti, 1))}>▶</button>
            <button type="button" className="btn btn-ghost cx-mini"
              onClick={() => del.ask(`「${t.name || '이름 없는 탭'}」 탭을 삭제할까요?`, () => edit(ts => removeAt(ts, ti)), '탭 안의 내용도 모두 사라집니다.')}>탭 삭제</button>
          </div>
          <SectionsEditor sections={t.sections}
            edit={fn => edit(ts => ts.map((x, k) => (k === ti ? { ...x, sections: fn(x.sections) } : x)))} />
        </div>
      ))}
      <div><button type="button" className="btn btn-ghost cx-mini" onClick={() => edit(ts => [...ts, make()])}>＋ 탭 추가</button></div>
      {del.element}
    </>
  );
}
