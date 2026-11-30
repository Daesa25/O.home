'use client';
/**
 * 오너(Owner) 페이지 — 참고 사이트(OC-homepage)의 owner 화면을 O.home 구조로 옮긴 것.
 *
 *   왼쪽  : 프로필 카드 (사진·이름·소개) + 링크 배너 묶음
 *   오른쪽: 탭 버튼 + 링크 버튼, 그 아래 탭 내용(표·글·이미지)
 *
 * 내용은 전부 설정 한 칸(ohome.owner.v1)에 저장되고, 관리자는 이 자리에서 ✎ EDIT으로 바로 고친다.
 * 이 페이지에는 따로 큰 제목을 두지 않는다 — 수정 버튼이 왼쪽 위에 있다. (OC · Pair 편집 화면과 같은 모양)
 */
import React, { useEffect, useState } from 'react';
import './owner.css';
import { useAuth } from '@/lib/auth';
import { useBlobUrl } from '@/lib/blobStore';
import {
  useOwner, defaultOwner,
  OwnerDoc, OwnerProfile, OwnerTab, OwnerSection, OwnerBannerGroup, OwnerBanner, OwnerLink,
} from '@/lib/ownerStore';
import { newId } from '@/lib/postStore';
import {
  Upload, Thumb, ImageField, TabsEditor, Fld, EdTabs, safeHref, move, patchAt, removeAt,
} from '@/components/owner/shared';
import { KInput, KTextarea, KStep } from '@/components/ui/Kit';
import { Lightbox } from '@/components/ui/Lightbox';
import { useConfirmDelete } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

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

type Edit = (fn: (d: OwnerDoc) => OwnerDoc) => void;
type Sub = 'profile' | 'links' | 'banner' | 'tabs';
const SUBS: { key: Sub; label: string }[] = [
  { key: 'profile', label: '프로필 카드' },
  { key: 'links', label: '링크 버튼' },
  { key: 'banner', label: '배너' },
  { key: 'tabs', label: '탭 내용' },
];

function BannerEditor({ doc, edit }: { doc: OwnerDoc; edit: Edit }) {
  const del = useConfirmDelete();
  const [sel, setSel] = useState(0);
  const groups = doc.banner.groups;
  const gi = Math.min(sel, Math.max(groups.length - 1, 0));
  const g: OwnerBannerGroup | undefined = groups[gi];
  const setGroups = (fn: (g: OwnerBannerGroup[]) => OwnerBannerGroup[]) =>
    edit(d => ({ ...d, banner: { ...d.banner, groups: fn(d.banner.groups) } }));
  const setItems = (fn: (items: OwnerBanner[]) => OwnerBanner[]) =>
    setGroups(gs => gs.map((x, k) => (k === gi ? { ...x, items: fn(x.items) } : x)));
  return (
    <div className="ed-body">
      <div className="ed-card">
        <div className="ed-card-h"><b>배너</b><span>왼쪽 카드 아래에 나와요 — 묶음을 모두 지우거나 비우면 숨겨져요</span></div>
        <div className="cx-row">
          <span className="cx-lb">한 줄에</span>
          <KStep value={doc.banner.columns} min={1} max={6} suffix="개" onChange={v => edit(d => ({ ...d, banner: { ...d.banner, columns: v } }))} />
        </div>
      </div>
      <div className="ed-chips">
        {groups.map((x, i) => <button key={x.id} type="button" className={`ed-chip${i === gi ? ' on' : ''}`} onClick={() => setSel(i)}>{x.name || '(이름 없음)'}</button>)}
        <button type="button" className="ed-chip ed-chip--add"
          onClick={() => { setGroups(gs => [...gs, { id: `bn-${newId()}`, name: '', items: [{ name: '' }] }]); setSel(groups.length); }}>＋ 묶음 추가</button>
      </div>
      {g && (
        <div className="ed-card" key={g.id}>
          <div className="cx-row">
            <KInput placeholder="묶음 이름 (예: Friends)" value={g.name}
              onChange={e => { const v = e.target.value; setGroups(gs => patchAt(gs, gi, { name: v })); }} />
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => { setGroups(gs => move(gs, gi, -1)); setSel(Math.max(gi - 1, 0)); }}>◀ 앞으로</button>
            <button type="button" className="btn btn-ghost cx-mini" onClick={() => { setGroups(gs => move(gs, gi, 1)); setSel(Math.min(gi + 1, groups.length - 1)); }}>뒤로 ▶</button>
            <button type="button" className="btn btn-ghost cx-mini"
              onClick={() => del.ask(`「${g.name || '이름 없는 묶음'}」 묶음을 삭제할까요?`, () => { setGroups(gs => removeAt(gs, gi)); setSel(Math.max(gi - 1, 0)); })}>묶음 삭제</button>
          </div>
          {g.items.map((it, ii) => (
            <div className="ed-rel" key={ii}>
              <div className="cx-row">
                <b className="pr-ed-n">{ii + 1}</b>
                <Thumb src={it.image} />
                <KInput placeholder="이름" value={it.name} onChange={e => { const v = e.target.value; setItems(its => patchAt(its, ii, { name: v })); }} />
                <KInput placeholder="눌렀을 때 갈 주소" value={it.link ?? ''} onChange={e => { const v = e.target.value; setItems(its => patchAt(its, ii, { link: v })); }} />
              </div>
              <div className="cx-row">
                <Upload onRefs={r => setItems(its => patchAt(its, ii, { image: r[0] }))}>이미지 올리기</Upload>
                {it.image && <button type="button" className="btn btn-ghost cx-mini" onClick={() => setItems(its => patchAt(its, ii, { image: '' }))}>이미지 빼기</button>}
                <span style={{ flex: 1 }} />
                <button type="button" className="btn btn-ghost cx-mini" onClick={() => setItems(its => move(its, ii, -1))}>▲</button>
                <button type="button" className="btn btn-ghost cx-mini" onClick={() => setItems(its => move(its, ii, 1))}>▼</button>
                <button type="button" className="btn btn-ghost cx-mini" onClick={() => setItems(its => removeAt(its, ii))}>삭제</button>
              </div>
            </div>
          ))}
          <div><button type="button" className="btn btn-ghost cx-mini" onClick={() => setItems(its => [...its, { name: '' }])}>＋ 배너 추가</button></div>
        </div>
      )}
      {del.element}
    </div>
  );
}

function OwnerEditor({ doc, edit }: { doc: OwnerDoc; edit: Edit }) {
  const [sub, setSub] = useState<Sub>('profile');
  const p = doc.profile;
  const setProfile = (patch: Partial<OwnerProfile>) => edit(d => ({ ...d, profile: { ...d.profile, ...patch } }));
  const setLinks = (fn: (l: OwnerLink[]) => OwnerLink[]) => edit(d => ({ ...d, profile: { ...d.profile, links: fn(d.profile.links) } }));

  return (
    <div className="panel ed">
      <div className="ed-body">
        <EdTabs tabs={SUBS} value={sub} onChange={setSub} />

        {sub === 'profile' && (
          <>
            <div className="ed-card">
              <ImageField label="사진" value={p.image} onChange={x => setProfile({ image: x })} />
              <div className="cx-row">
                <span className="cx-lb oc-fl">사진 모양</span>
                <div className="mini-seg">
                  <button type="button" className={p.shape === 'circle' ? 'on' : ''} onClick={() => setProfile({ shape: 'circle' })}>동그라미</button>
                  <button type="button" className={p.shape === 'square' ? 'on' : ''} onClick={() => setProfile({ shape: 'square' })}>둥근 네모</button>
                </div>
              </div>
            </div>
            <div className="ed-grid">
              <Fld label="이름 (닉네임)"><KInput value={p.name} onChange={e => setProfile({ name: e.target.value })} /></Fld>
              <Fld label="영문 (작은 글씨)"><KInput value={p.en ?? ''} onChange={e => setProfile({ en: e.target.value })} /></Fld>
              <Fld label="소개 — 줄바꿈 가능 (카드에는 최대 4줄까지 보여요)" wide>
                <KTextarea value={p.intro} style={{ minHeight: 96 }} onChange={e => setProfile({ intro: e.target.value })} />
              </Fld>
            </div>
          </>
        )}

        {sub === 'links' && (
          <div className="ed-card">
            <div className="ed-card-h"><b>링크 버튼</b><span>탭 옆에 나오는 버튼 — 새 창으로 열려요</span></div>
            {p.links.map((l, i) => (
              <div className="cx-row" key={i}>
                <KInput placeholder="버튼 이름" value={l.name} onChange={e => { const v = e.target.value; setLinks(ls => patchAt(ls, i, { name: v })); }} />
                <KInput placeholder="https://..." value={l.url} onChange={e => { const v = e.target.value; setLinks(ls => patchAt(ls, i, { url: v })); }} />
                <button type="button" className="btn btn-ghost cx-mini" onClick={() => setLinks(ls => move(ls, i, -1))}>▲</button>
                <button type="button" className="btn btn-ghost cx-mini" onClick={() => setLinks(ls => move(ls, i, 1))}>▼</button>
                <button type="button" className="btn btn-ghost cx-mini" onClick={() => setLinks(ls => removeAt(ls, i))}>삭제</button>
              </div>
            ))}
            <div><button type="button" className="btn btn-ghost cx-mini" onClick={() => setLinks(ls => [...ls, { name: '', url: '' }])}>＋ 링크 추가</button></div>
          </div>
        )}

        {sub === 'banner' && <BannerEditor doc={doc} edit={edit} />}

        {sub === 'tabs' && (
          <TabsEditor<OwnerTab> tabs={doc.tabs}
            make={() => ({ id: `tab-${newId()}`, name: '', sections: [] })}
            edit={fn => edit(d => ({ ...d, tabs: fn(d.tabs) }))} />
        )}
      </div>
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

  const buttons = editing ? (
    <>
      <button className="btn btn-dark" onClick={done}>SAVE</button>
      <button className="btn btn-ghost" onClick={() => setEditing(false)}>CANCEL</button>
      <button className="btn btn-ghost" onClick={() => setDraft(defaultOwner())}>예시로 되돌리기</button>
    </>
  ) : <button className="btn btn-dark" onClick={start}>✎ EDIT</button>;

  return (
    <section className="page">
      {/* 제목 없이 — 수정 버튼은 왼쪽 위 */}
      {isAdmin && <div className="cx-actionrow">{buttons}</div>}

      {loaded && (editing
        ? (
          <>
            <OwnerEditor doc={draft} edit={edit} />
            <div className="ed-bar">
              <span>오너 페이지를 수정하는 중 — SAVE를 눌러야 저장돼요</span>
              {buttons}
            </div>
          </>
        )
        : <OwnerView doc={doc} />)}
    </section>
  );
}
