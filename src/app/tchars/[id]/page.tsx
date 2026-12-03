'use client';
// TRPG 캐릭터 상세 — OC 화면과 같은 모양: 왼쪽 바깥 버튼 줄(뒤로가기·수정·삭제), 표정 버튼, 가운데 스탠딩, 오른쪽 정보 · 능력치 · 탭
import React, { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import '@/app/oc/oc.css';
import { useAuth } from '@/lib/auth';
import { useLocalList } from '@/lib/postStore';
import { TrpgChar, TCHAR_SEED, faceCrop } from '@/lib/tcharStore';
import { sanitizeHtml } from '@/lib/sanitize';
import { SectionsView, Pic, BackBtn, IconBtn, usePageIsLight } from '@/components/owner/shared';
import { CroppedBlobImg } from '@/components/ui/CropEditor';
import { TcRelationsView } from '@/components/trpg/tcharParts';
import { Lightbox } from '@/components/ui/Lightbox';
import { ConfirmModal } from '@/components/ui/Modal';

export default function TCharDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { isAdmin } = useAuth();
  const [tchars, setTchars, loaded] = useLocalList<TrpgChar>('ohome.tchars.v1', TCHAR_SEED);
  const [faceIdx, setFaceIdx] = useState(0);
  const [tabIdx, setTabIdx] = useState(0);
  const [delAsk, setDelAsk] = useState(false);
  const [lbOpen, setLbOpen] = useState(false);
  const [gal, setGal] = useState<{ srcs: string[]; i: number } | null>(null);   // 탭 안 갤러리 이미지 확대

  const light = usePageIsLight();   // 흰 배경 그림을 바탕에 얹는 처리는 밝은 바탕에서만
  const c = tchars.find(x => x.id === id);
  if (!loaded) return <section className="page" />;
  if (!c) {
    return (
      <section className="page">
        <div className="cx-actionrow"><BackBtn href="/tchars" /></div>
        <p className="hint" style={{ textAlign: 'center', padding: '60px 0' }}>캐릭터를 찾을 수 없습니다</p>
      </section>
    );
  }

  const faces = c.faces;
  const vi = Math.min(faceIdx, Math.max(faces.length - 1, 0));
  const face = faces[vi];
  const tabs = c.tabs ?? [];
  const tab = tabs[tabIdx] ?? tabs[0];
  const stats = c.stats ?? [];
  const statMax = c.statMax ?? 100;
  const legacyDesc = (c.desc ?? '').replace(/<[^>]*>/g, '').trim() ? (c.desc ?? '') : '';   // 예전 설명 — 글이 있을 때만
  const meta: [string, string][] = ([['Scenario', c.scenario], ['Rule', c.rule], ['Role', c.role]] as [string, string][]).filter(m => m[1]);
  const withImg = faces.filter(f => f.imgId);

  return (
    <section className="page cx-fit cx-wide">
      {/* 블록(카드) 없이 페이지 가로 전체를 쓴다 — 글자·선 색은 페이지 테마를 따른다 */}
      <>
        <div className={`oc-pf cx-theme is-bare${faces.length > 1 ? '' : ' no-var'}`}
          style={{ '--stand-size': '780px', '--bg-op': 0.12 } as React.CSSProperties}>
          {/* 표정(스탠딩 버전) 버튼 */}
          {faces.length > 1 && (
            <ul className="oc-variants">
              {faces.map((f, i) => (
                <li key={f.id} className={i === vi ? 'is-active' : ''}>
                  <button type="button" className="oc-var" onClick={() => setFaceIdx(i)}>
                    <span className="oc-var-dot" />
                    {/* 편집에서 정한 1:1 썸네일(인장) — 누르면 오른쪽 스탠딩은 원본으로 바뀐다 */}
                    <span className="oc-var-thumb"><CroppedBlobImg fileRef={f.imgId} crop={faceCrop(c, f)} ph={f.ph ?? c.ph} alt={f.label ?? ''} /></span>
                    <span className="oc-var-label">{f.label || `${i + 1}`}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {/* 스탠딩 — 눌러서 확대 */}
          <figure className={`oc-stand${light ? ' is-blend' : ''}${face?.imgId ? ' is-click' : ''}`}
            onClick={() => { if (face?.imgId) setLbOpen(true); }}>
            {face?.imgId
              ? <Pic key={face.id} src={face.imgId} alt={c.name} className="oc-stand-img" />
              : <div className="oc-stand-ph">STANDING IMAGE</div>}
          </figure>

          <div className="oc-panel" key={`pn-${face?.id}`}>
            <header className="oc-head">
              <div className="oc-headtext">
                {c.nick && <p className="oc-ruby">{c.nick}</p>}
                <h2 className="oc-name">{c.name}</h2>
                {c.en && <p className="oc-en">{c.en}</p>}
                {meta.length > 0 && (
                  <dl className="oc-meta">
                    {meta.map(m => <React.Fragment key={m[0]}><dt>{m[0]}</dt><dd>{m[1]}</dd></React.Fragment>)}
                  </dl>
                )}
              </div>
            </header>

            {stats.length > 0 && (
              <div className="oc-stats">
                {stats.map((s, i) => {
                  const max = s.max ?? statMax;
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

            {tabs.length > 1 && (
              <nav className="oc-tabs">
                {tabs.map((t, i) => (
                  <button key={t.id} type="button" className={`oc-tab${t === tab ? ' is-active' : ''}`} onClick={() => setTabIdx(i)}>{t.name}</button>
                ))}
              </nav>
            )}

            <div className="oc-body" key={`${face?.id}-${tab?.id}`}>
              {/* 예전 방식으로 적은 간단한 설명 — 첫 탭(또는 탭이 없을 때) 맨 위 */}
              {legacyDesc && (tabIdx === 0 || !tab) && (
                <div className="oc-desc-legacy post-body" dangerouslySetInnerHTML={{ __html: sanitizeHtml(c.desc) }} />
              )}
              {tab?.auto && <TcRelationsView relations={c.relations ?? []} />}
              {tab && <SectionsView sections={tab.sections} onOpen={(srcs, i) => setGal({ srcs, i })} />}
              {!tab && !legacyDesc && <p className="hint">아직 소개가 없습니다</p>}
            </div>
          </div>

          {gal && <Lightbox srcs={gal.srcs} index={gal.i} onClose={() => setGal(null)} />}
          {lbOpen && face?.imgId && (
            <Lightbox srcs={withImg.map(f => f.imgId!)} index={Math.max(withImg.findIndex(f => f.id === face.id), 0)} onClose={() => setLbOpen(false)} />
          )}
        </div>

        {/* 뒤로가기 · 수정 · 삭제 — 스테이지 아래 왼쪽 (페어와 같은 자리, 수정은 연필만) */}
        <div className="cx-footrow">
          <BackBtn href="/tchars" />
          {isAdmin && <IconBtn title="이 캐릭터 수정" onClick={() => router.push(`/tchars/${c.id}/edit`)}>✎</IconBtn>}
          {isAdmin && <IconBtn title="삭제" onClick={() => setDelAsk(true)}>🗑</IconBtn>}
        </div>
      </>

      <ConfirmModal open={delAsk} title={`「${c.name}」를 삭제하시겠습니까?`}
        body="삭제한 캐릭터는 복구할 수 없습니다."
        onClose={() => setDelAsk(false)}
        buttons={[
          { label: 'DELETE', kind: 'accent', onClick: () => { setTchars(tchars.filter(x => x.id !== c.id)); router.push('/tchars'); } },
          { label: 'CANCEL', kind: 'ghost', onClick: () => setDelAsk(false) },
        ]} />
    </section>
  );
}
