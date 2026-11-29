'use client';
/**
 * 오너(Owner) 페이지 — 참고 사이트(OC-homepage)의 owner 화면을 O.home 구조로 옮긴 것.
 *
 *   왼쪽  : 프로필 카드 (사진·이름·소개) + 링크 배너 묶음
 *   오른쪽: 탭 버튼 + 링크 버튼, 그 아래 탭 내용(표·글·이미지)
 *
 * 내용은 전부 설정 한 칸(ohome.owner.v1)에 저장되고, 관리자는 이 자리에서 ✎ EDIT으로 바로 고친다.
 * 큰 제목·설명 문구는 다른 페이지와 똑같이 메뉴 관리 / 연필(✎)로 바꾼다.
 */
import React, { useEffect, useRef, useState } from 'react';
import './owner.css';
import { useAuth } from '@/lib/auth';
import { useBlobUrl, putBlob } from '@/lib/blobStore';
import {
  useOwner, defaultOwner,
  OwnerDoc, OwnerProfile, OwnerTab, OwnerSection, OwnerBannerGroup, OwnerBanner, OwnerLink,
} from '@/lib/ownerStore';
import { newId } from '@/lib/postStore';
import { KInput, KTextarea, KStep } from '@/components/ui/Kit';
import { Lightbox } from '@/components/ui/Lightbox';
import { useConfirmDelete } from '@/components/ui/Modal';
import { PageTitle, EditableDesc } from '@/components/ui/PageText';
import { useToast } from '@/components/ui/Toast';

/* ---------- 작은 도구들 ---------- */

/** 링크 주소 정리 — http(s)·mailto만 통과, 스킴이 없으면 https를 붙이고, javascript: 같은 것은 버린다 */
function safeHref(raw?: string): string | null {
  const u = (raw ?? '').trim();
  if (!u) return null;
  if (/^(https?:|mailto:)/i.test(u)) return u;
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return null;
  return `https://${u.replace(/^\/+/, '')}`;
}

const move = <T,>(arr: T[], i: number, d: number): T[] => {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const a = arr.slice();
  [a[i], a[j]] = [a[j], a[i]];
  return a;
};
const patchAt = <T,>(arr: T[], i: number, p: Partial<T>): T[] => arr.map((x, k) => (k === i ? { ...x, ...p } : x));
const removeAt = <T,>(arr: T[], i: number): T[] => arr.filter((_, k) => k !== i);

/* ---------- 보기 ---------- */

function Avatar({ image, shape }: { image?: string; shape: OwnerProfile['shape'] }) {
  const url = useBlobUrl(image);
  return (
    <div className={`ow-avatar${shape === 'square' ? ' is-square' : ''}${url ? '' : ' is-empty'}`}
      style={url ? { backgroundImage: `url("${url.replace(/"/g, '%22')}")` } : undefined} />
  );
}

function BannerItem({ name, image, link }: { name: string; image?: string; link?: string }) {
  const url = useBlobUrl(image);
  const href = safeHref(link);
  const inner = url
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={url} alt={name} title={name} />
    : <span>{name}</span>;
  const cls = `bn-item${url ? '' : ' is-text'}`;
  return href
    ? <a className={cls} href={href} target="_blank" rel="noopener noreferrer" title={name}>{inner}</a>
    : <div className={cls} title={name}>{inner}</div>;
}

function Banners({ doc }: { doc: OwnerDoc }) {
  const groups = doc.banner.groups.filter(g => g.items.length > 0);
  if (!groups.length) return null;
  return (
    <div className="ow-banners" style={{ '--bn-cols': doc.banner.columns } as React.CSSProperties}>
      {groups.map(g => (
        <div className="bn-group" key={g.id}>
          {g.name && <div className="bn-label">{g.name}</div>}
          <div className="bn-grid">
            {g.items.map((it, i) => <BannerItem key={i} name={it.name} image={it.image} link={it.link} />)}
          </div>
        </div>
      ))}
    </div>
  );
}

function GalThumb({ src, onClick }: { src: string; onClick: () => void }) {
  const url = useBlobUrl(src);
  return (
    <button type="button" className="ow-gal-item" onClick={onClick}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img src={url} alt="" loading="lazy" /> : <span className="ph" />}
    </button>
  );
}

function Section({ s, onOpen }: { s: OwnerSection; onOpen: (srcs: string[], i: number) => void }) {
  const hasHead = !!(s.title || s.en);
  return (
    <section className={`ow-sec${hasHead ? '' : ' plain'}`}>
      {hasHead && (
        <div className="ow-sec-head">
          <h3>{s.title}</h3>
          {s.en && <span>{s.en}</span>}
        </div>
      )}
      {s.rows.length > 0 && (
        <dl className="ow-rows">
          {s.rows.map((r, i) => (
            <React.Fragment key={i}>
              <dt>{r[0]}</dt>
              <dd>{r[1]}</dd>
            </React.Fragment>
          ))}
        </dl>
      )}
      {s.text && <p className="ow-text">{s.text}</p>}
      {s.images.length > 0 && (
        <div className="ow-gal" style={{ '--cols': s.columns || 3 } as React.CSSProperties}>
          {s.images.map((im, i) => <GalThumb key={`${im}-${i}`} src={im} onClick={() => onOpen(s.images, i)} />)}
        </div>
      )}
    </section>
  );
}

function OwnerView({ doc }: { doc: OwnerDoc }) {
  const [tabId, setTabId] = useState('');
  const [lb, setLb] = useState<{ srcs: string[]; i: number } | null>(null);
  const tab = doc.tabs.find(t => t.id === tabId) ?? doc.tabs[0];
  const p = doc.profile;
  const links = p.links.map(l => ({ ...l, href: safeHref(l.url) })).filter(l => l.name && l.href);

  return (
    <div className="ow">
      <aside className="panel ow-card">
        <Avatar image={p.image} shape={p.shape} />
        <h2 className="ow-name">{p.name}</h2>
        {p.en && <p className="ow-en">{p.en}</p>}
        {p.intro && <p className="ow-intro">{p.intro}</p>}
        <Banners doc={doc} />
      </aside>

      <div className="ow-right">
        {(doc.tabs.length > 0 || links.length > 0) && (
          <div className="ow-top">
            <nav className="ow-nav">
              {doc.tabs.map(t => (
                <button key={t.id} type="button" className={`ow-tab${t.id === tab?.id ? ' on' : ''}`}
                  onClick={() => setTabId(t.id)}>{t.name}</button>
              ))}
            </nav>
            {links.length > 0 && (
              <div className="ow-links">
                {links.map((l, i) => (
                  <a key={i} className="ow-link" href={l.href!} target="_blank" rel="noopener noreferrer">
                    {l.name}<i>↗</i>
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="panel ow-panel">
          {tab && tab.sections.length > 0
            ? tab.sections.map(s => <Section key={s.id} s={s} onOpen={(srcs, i) => setLb({ srcs, i })} />)
            : <p className="hint" style={{ textAlign: 'center', padding: '38px 0', margin: 0 }}>아직 준비 중입니다</p>}
        </div>
      </div>

      {lb && <Lightbox srcs={lb.srcs} index={lb.i} onClose={() => setLb(null)} />}
    </div>
  );
}

/* ---------- 편집 ---------- */

/** 이미지 올리기 버튼 — 올린 뒤 참조(서버 모드면 공개 URL)를 돌려준다 */
function Upload({ multiple, onRefs, children }: {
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
      <button type="button" className="btn btn-ghost ow-mini" onClick={() => ref.current?.click()}>{children}</button>
    </>
  );
}

function Thumb({ src }: { src?: string }) {
  const url = useBlobUrl(src);
  return (
    <span className="ow-thumb">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img src={url} alt="" /> : null}
    </span>
  );
}

type Edit = (fn: (d: OwnerDoc) => OwnerDoc) => void;

function OwnerEditor({ doc, edit }: { doc: OwnerDoc; edit: Edit }) {
  const del = useConfirmDelete();
  const p = doc.profile;

  const setProfile = (patch: Partial<OwnerProfile>) => edit(d => ({ ...d, profile: { ...d.profile, ...patch } }));
  const setTabs = (fn: (t: OwnerTab[]) => OwnerTab[]) => edit(d => ({ ...d, tabs: fn(d.tabs) }));
  const setSecs = (ti: number, fn: (s: OwnerSection[]) => OwnerSection[]) =>
    setTabs(t => t.map((x, k) => (k === ti ? { ...x, sections: fn(x.sections) } : x)));
  const setGroups = (fn: (g: OwnerBannerGroup[]) => OwnerBannerGroup[]) =>
    edit(d => ({ ...d, banner: { ...d.banner, groups: fn(d.banner.groups) } }));
  /* 아래 세 도우미는 「지금 값」을 받아 고친다 — 이미지 업로드처럼 늦게 끝나는 일이 있어도
     그 사이에 입력한 다른 칸을 옛 값으로 덮어쓰지 않게 한다 */
  const setLinks = (fn: (l: OwnerLink[]) => OwnerLink[]) =>
    edit(d => ({ ...d, profile: { ...d.profile, links: fn(d.profile.links) } }));
  const setItems = (gi: number, fn: (items: OwnerBanner[]) => OwnerBanner[]) =>
    setGroups(gs => gs.map((g, k) => (k === gi ? { ...g, items: fn(g.items) } : g)));
  const setSec = (ti: number, si: number, fn: (s: OwnerSection) => Partial<OwnerSection>) =>
    setSecs(ti, ss => ss.map((x, k) => (k === si ? { ...x, ...fn(x) } : x)));

  return (
    <div className="panel ow-ed">
      {/* ===== 프로필 ===== */}
      <div className="ow-ed-block">
        <h4>프로필 카드</h4>
        <div className="ow-ed-row">
          <Thumb src={p.image} />
          <Upload onRefs={r => setProfile({ image: r[0] })}>사진 올리기</Upload>
          {p.image && <button type="button" className="btn btn-ghost ow-mini" onClick={() => setProfile({ image: '' })}>사진 지우기</button>}
          <div className="mini-seg">
            <button type="button" className={p.shape === 'circle' ? 'on' : ''} onClick={() => setProfile({ shape: 'circle' })}>동그라미</button>
            <button type="button" className={p.shape === 'square' ? 'on' : ''} onClick={() => setProfile({ shape: 'square' })}>둥근 네모</button>
          </div>
        </div>
        <div className="ow-ed-row">
          <KInput placeholder="이름 (닉네임)" value={p.name} onChange={e => setProfile({ name: e.target.value })} />
          <KInput placeholder="영문 (작은 글씨)" value={p.en ?? ''} onChange={e => setProfile({ en: e.target.value })} />
        </div>
        <KTextarea placeholder="소개 — 줄바꿈 가능 (카드에는 최대 4줄까지 보여요)" value={p.intro}
          onChange={e => setProfile({ intro: e.target.value })} style={{ minHeight: 80 }} />
      </div>

      {/* ===== 링크 버튼 ===== */}
      <div className="ow-ed-block">
        <h4>링크 버튼 <small>탭 옆에 나오는 버튼 (새 창으로 열려요)</small></h4>
        {p.links.map((l, i) => (
          <div className="ow-ed-row" key={i}>
            <KInput placeholder="버튼 이름" value={l.name} onChange={e => { const v = e.target.value; setLinks(ls => patchAt(ls, i, { name: v })); }} />
            <KInput placeholder="https://..." value={l.url} onChange={e => { const v = e.target.value; setLinks(ls => patchAt(ls, i, { url: v })); }} />
            <button type="button" className="btn btn-ghost ow-mini" onClick={() => setLinks(ls => removeAt(ls, i))}>삭제</button>
          </div>
        ))}
        <button type="button" className="btn btn-ghost ow-mini" onClick={() => setLinks(ls => [...ls, { name: '', url: '' }])}>＋ 링크 추가</button>
      </div>

      {/* ===== 배너 ===== */}
      <div className="ow-ed-block">
        <h4>배너 <small>왼쪽 카드 아래 — 비우면 숨겨져요</small></h4>
        <div className="ow-ed-row">
          <span className="cp-lb">한 줄에</span>
          <KStep value={doc.banner.columns} min={1} max={6} suffix="개"
            onChange={v => edit(d => ({ ...d, banner: { ...d.banner, columns: v } }))} />
        </div>
        {doc.banner.groups.map((g, gi) => (
          <div className="ow-ed-box" key={g.id}>
            <div className="ow-ed-row">
              <KInput placeholder="묶음 이름 (예: Friends)" value={g.name}
                onChange={e => { const v = e.target.value; setGroups(gs => patchAt(gs, gi, { name: v })); }} />
              <button type="button" className="btn btn-ghost ow-mini" onClick={() => setGroups(gs => move(gs, gi, -1))}>▲</button>
              <button type="button" className="btn btn-ghost ow-mini" onClick={() => setGroups(gs => move(gs, gi, 1))}>▼</button>
              <button type="button" className="btn btn-ghost ow-mini"
                onClick={() => del.ask(`「${g.name || '이름 없는 묶음'}」 묶음을 삭제할까요?`, () => setGroups(gs => removeAt(gs, gi)))}>묶음 삭제</button>
            </div>
            {g.items.map((it, ii) => (
              <div className="ow-ed-row" key={ii}>
                <Thumb src={it.image} />
                <KInput placeholder="이름" value={it.name}
                  onChange={e => { const v = e.target.value; setItems(gi, its => patchAt(its, ii, { name: v })); }} />
                <KInput placeholder="눌렀을 때 갈 주소" value={it.link ?? ''}
                  onChange={e => { const v = e.target.value; setItems(gi, its => patchAt(its, ii, { link: v })); }} />
                <Upload onRefs={r => setItems(gi, its => patchAt(its, ii, { image: r[0] }))}>이미지</Upload>
                {it.image && (
                  <button type="button" className="btn btn-ghost ow-mini"
                    onClick={() => setItems(gi, its => patchAt(its, ii, { image: '' }))}>이미지 빼기</button>
                )}
                <button type="button" className="btn btn-ghost ow-mini"
                  onClick={() => setItems(gi, its => removeAt(its, ii))}>삭제</button>
              </div>
            ))}
            <button type="button" className="btn btn-ghost ow-mini"
              onClick={() => setItems(gi, its => [...its, { name: '' }])}>＋ 배너 추가</button>
          </div>
        ))}
        <button type="button" className="btn btn-ghost ow-mini"
          onClick={() => setGroups(gs => [...gs, { id: `bn-${newId()}`, name: '', items: [{ name: '' }] }])}>＋ 묶음 추가</button>
      </div>

      {/* ===== 탭 ===== */}
      <div className="ow-ed-block">
        <h4>탭 내용 <small>오른쪽 탭 버튼과 그 안의 내용</small></h4>
        {doc.tabs.map((t, ti) => (
          <div className="ow-ed-box" key={t.id}>
            <div className="ow-ed-row">
              <KInput placeholder="탭 이름 (예: About)" value={t.name}
                onChange={e => { const v = e.target.value; setTabs(ts => patchAt(ts, ti, { name: v })); }} />
              <button type="button" className="btn btn-ghost ow-mini" onClick={() => setTabs(ts => move(ts, ti, -1))}>◀</button>
              <button type="button" className="btn btn-ghost ow-mini" onClick={() => setTabs(ts => move(ts, ti, 1))}>▶</button>
              <button type="button" className="btn btn-ghost ow-mini"
                onClick={() => del.ask(`「${t.name || '이름 없는 탭'}」 탭을 삭제할까요?`, () => setTabs(ts => removeAt(ts, ti)), '탭 안의 내용도 모두 사라집니다.')}>탭 삭제</button>
            </div>

            {t.sections.map((s, si) => (
              <div className="ow-ed-sec" key={s.id}>
                <div className="ow-ed-row">
                  <KInput placeholder="제목 (비우면 제목 바가 없어요)" value={s.title}
                    onChange={e => { const v = e.target.value; setSecs(ti, ss => patchAt(ss, si, { title: v })); }} />
                  <KInput placeholder="영문 (예: PROFILE)" value={s.en ?? ''} style={{ maxWidth: 160 }}
                    onChange={e => { const v = e.target.value; setSecs(ti, ss => patchAt(ss, si, { en: v })); }} />
                  <button type="button" className="btn btn-ghost ow-mini" onClick={() => setSecs(ti, ss => move(ss, si, -1))}>▲</button>
                  <button type="button" className="btn btn-ghost ow-mini" onClick={() => setSecs(ti, ss => move(ss, si, 1))}>▼</button>
                  <button type="button" className="btn btn-ghost ow-mini"
                    onClick={() => del.ask(`「${s.title || '이름 없는 칸'}」 칸을 삭제할까요?`, () => setSecs(ti, ss => removeAt(ss, si)))}>칸 삭제</button>
                </div>

                <div className="cp-lb">표 (항목 — 내용)</div>
                {s.rows.map((r, ri) => (
                  <div className="ow-ed-row" key={ri}>
                    <KInput placeholder="항목" value={r[0]} style={{ maxWidth: 160 }}
                      onChange={e => { const v = e.target.value; setSec(ti, si, cur => ({ rows: cur.rows.map((x, k) => (k === ri ? [v, x[1]] : x)) as [string, string][] })); }} />
                    <KInput placeholder="내용" value={r[1]}
                      onChange={e => { const v = e.target.value; setSec(ti, si, cur => ({ rows: cur.rows.map((x, k) => (k === ri ? [x[0], v] : x)) as [string, string][] })); }} />
                    <button type="button" className="btn btn-ghost ow-mini"
                      onClick={() => setSec(ti, si, cur => ({ rows: removeAt(cur.rows, ri) }))}>삭제</button>
                  </div>
                ))}
                <button type="button" className="btn btn-ghost ow-mini"
                  onClick={() => setSec(ti, si, cur => ({ rows: [...cur.rows, ['', ''] as [string, string]] }))}>＋ 표에 줄 추가</button>

                <div className="cp-lb">글</div>
                <KTextarea placeholder="글 내용 — 줄바꿈 가능" value={s.text ?? ''} style={{ minHeight: 64 }}
                  onChange={e => { const v = e.target.value; setSecs(ti, ss => patchAt(ss, si, { text: v })); }} />

                <div className="cp-lb">이미지</div>
                <div className="ow-ed-row">
                  {s.images.map((im, ii) => (
                    <span className="ow-ed-img" key={`${im}-${ii}`}>
                      <Thumb src={im} />
                      <button type="button" className="ow-x" title="빼기"
                        onClick={() => setSec(ti, si, cur => ({ images: removeAt(cur.images, ii) }))}>✕</button>
                    </span>
                  ))}
                  <Upload multiple onRefs={r => setSec(ti, si, cur => ({ images: [...cur.images, ...r] }))}>＋ 이미지 추가</Upload>
                  <span className="cp-lb">한 줄에</span>
                  <KStep value={s.columns || 3} min={1} max={6} suffix="장"
                    onChange={v => setSecs(ti, ss => patchAt(ss, si, { columns: v }))} />
                </div>
              </div>
            ))}
            <button type="button" className="btn btn-ghost ow-mini"
              onClick={() => setSecs(ti, ss => [...ss, { id: `sec-${newId()}`, title: '', en: '', rows: [], text: '', images: [] }])}>＋ 칸 추가</button>
          </div>
        ))}
        <button type="button" className="btn btn-ghost ow-mini"
          onClick={() => setTabs(ts => [...ts, { id: `tab-${newId()}`, name: '', sections: [] }])}>＋ 탭 추가</button>
      </div>

      <p className="hint" style={{ margin: 0 }}>SAVE를 눌러야 저장돼요. 이미지는 올리는 즉시 저장소에 올라가고, 어느 칸에도 쓰이지 않으면 환경설정의 이미지 정리에서 지울 수 있어요.</p>
      {del.element}
    </div>
  );
}

/* ---------- 페이지 ---------- */

export default function OwnerPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const [doc, save, loaded] = useOwner();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<OwnerDoc>(doc);

  // 관리자가 아니게 되면(로그아웃) 편집 상태를 닫는다
  useEffect(() => { if (!isAdmin) setEditing(false); }, [isAdmin]);

  const start = () => { setDraft(JSON.parse(JSON.stringify(doc)) as OwnerDoc); setEditing(true); };
  const done = () => { save(draft); setEditing(false); toast('저장되었습니다'); };
  const edit: Edit = fn => setDraft(prev => fn(prev));

  return (
    <section className="page">
      <div className="page-head">
        <PageTitle>OWNER</PageTitle>
        <EditableDesc k="owner-desc" def="About the owner" />
        {isAdmin && (
          <div className="head-actions">
            {editing ? (
              <>
                <button className="btn btn-ghost" onClick={() => setDraft(defaultOwner())}>예시로 되돌리기</button>
                <button className="btn btn-dark" onClick={done}>SAVE</button>
                <button className="btn btn-ghost" onClick={() => setEditing(false)}>CANCEL</button>
              </>
            ) : (
              <button className="btn btn-dark" onClick={start}>✎ EDIT</button>
            )}
          </div>
        )}
      </div>

      {loaded && (editing ? <OwnerEditor doc={draft} edit={edit} /> : <OwnerView doc={doc} />)}
    </section>
  );
}
