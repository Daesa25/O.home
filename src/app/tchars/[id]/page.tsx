'use client';
// TRPG 캐릭터 상세 — 왼쪽 위 뒤로가기·수정, 왼쪽 표정 버튼, 가운데 큰 스탠딩 + 겹친 SD, 오른쪽 이름·한문|영문·한 줄 소개와
// 정보 / 기능 / 소지품 / ETC 탭, 오른쪽 위 Role. 블록(카드) 없이 페이지 가로 전체를 쓴다.
import React, { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import '@/app/oc/oc.css';
import './tchar.css';
import { useAuth } from '@/lib/auth';
import { useLocalList } from '@/lib/postStore';
import { TrpgChar, TCHAR_SEED, faceCrop } from '@/lib/tcharStore';
import { sanitizeHtml } from '@/lib/sanitize';
import { SectionsView, Pic, BackBtn, IconBtn, usePageIsLight, accentVars } from '@/components/owner/shared';
import { TcRelationsView } from '@/components/trpg/tcharParts';
import { TcInfoView, TcSkillsView } from '@/components/trpg/tcharInfo';
import { CroppedBlobImg } from '@/components/ui/CropEditor';
import { Lightbox } from '@/components/ui/Lightbox';
import { ConfirmModal } from '@/components/ui/Modal';

export default function TCharDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { isAdmin } = useAuth();
  const [tchars, setTchars, loaded] = useLocalList<TrpgChar>('ohome.tchars.v1', TCHAR_SEED);
  const [faceIdx, setFaceIdx] = useState(0);
  const [tabKey, setTabKey] = useState('__info');
  const [delAsk, setDelAsk] = useState(false);
  const [lbOpen, setLbOpen] = useState(false);
  const [gal, setGal] = useState<{ srcs: string[]; i: number } | null>(null);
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
  const withImg = faces.filter(f => f.imgId);
  const legacyDesc = (c.desc ?? '').replace(/<[^>]*>/g, '').trim() ? (c.desc ?? '') : '';   // 예전 설명 — 글이 있을 때만

  // 탭: 정보 · 기능은 항상 있고, 그 뒤에 소지품 · ETC · 직접 만든 탭
  const customTabs = c.tabs ?? [];
  const tabList = [
    { key: '__info', name: '정보' },
    { key: '__skills', name: '기능' },
    ...customTabs.map(t => ({ key: t.id, name: t.name })),
  ];
  const curKey = tabList.some(t => t.key === tabKey) ? tabKey : '__info';
  const customTab = customTabs.find(t => t.id === curKey);
  const sub = [c.nick, c.en].filter(Boolean).join(' | ');

  return (
    <section className="page cx-fit cx-wide">
      <div className={`oc-pf cx-theme is-bare tc-stage${faces.length > 1 ? '' : ' no-var'}`}
        style={{ ...accentVars(c.color), '--stand-size': '820px', '--bg-op': 0.1, '--sd-w': `${c.sdSize ?? 24}%` } as React.CSSProperties}>

        {/* 왼쪽 위 — 뒤로가기 · 수정(연필) · 삭제 */}
        <div className="tc-topleft">
          <BackBtn href="/tchars" />
          {isAdmin && <IconBtn title="이 캐릭터 수정" onClick={() => router.push(`/tchars/${c.id}/edit`)}>✎</IconBtn>}
          {isAdmin && <IconBtn title="삭제" onClick={() => setDelAsk(true)}>🗑</IconBtn>}
        </div>

        {/* 오른쪽 위 — Role */}
        {c.role && <div className="tc-role">{c.role}</div>}

        {/* 왼쪽 — 표정 (편집에서 정한 1:1 썸네일 · 누르면 스탠딩이 원본으로 바뀐다) */}
        {faces.length > 1 && (
          <ul className="oc-variants">
            {faces.map((f, i) => (
              <li key={f.id} className={i === vi ? 'is-active' : ''}>
                <button type="button" className="oc-var" onClick={() => setFaceIdx(i)}>
                  <span className="oc-var-dot" />
                  <span className="oc-var-thumb"><CroppedBlobImg fileRef={f.imgId} crop={faceCrop(c, f)} ph={f.ph ?? c.ph} alt={f.label ?? ''} /></span>
                  <span className="oc-var-label">{f.label || `${i + 1}`}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {/* 가운데 — 큰 스탠딩 1개 + 겹쳐 놓은 SD */}
        <figure className={`oc-stand${light ? ' is-blend' : ''}${face?.imgId ? ' is-click' : ''}`}
          onClick={() => { if (face?.imgId) setLbOpen(true); }}>
          {face?.imgId
            ? <Pic key={face.id} src={face.imgId} alt={c.name} className="oc-stand-img" />
            : <div className="oc-stand-ph">STANDING IMAGE</div>}
          {c.sd && <Pic src={c.sd} alt={`${c.name} SD`} className="tc-sd" />}
        </figure>

        <div className="oc-panel" key={`pn-${face?.id}`}>
          <header className="oc-head">
            <div className="oc-headtext">
              <h2 className="oc-name">{c.name}</h2>
              {sub && <p className="tc-sub">{sub}</p>}
              {c.intro && <p className="tc-intro">{c.intro}</p>}
            </div>
          </header>

          <nav className="oc-tabs">
            {tabList.map(t => (
              <button key={t.key} type="button" className={`oc-tab${t.key === curKey ? ' is-active' : ''}`} onClick={() => setTabKey(t.key)}>{t.name}</button>
            ))}
          </nav>

          <div className="oc-body" key={`${face?.id}-${curKey}`}>
            {curKey === '__info' && (
              <>
                {legacyDesc && <div className="oc-desc-legacy post-body" dangerouslySetInnerHTML={{ __html: sanitizeHtml(c.desc) }} />}
                <TcInfoView c={c} />
              </>
            )}
            {curKey === '__skills' && <TcSkillsView skills={c.skills ?? []} />}
            {customTab && (
              <>
                {customTab.auto && <TcRelationsView relations={c.relations ?? []} />}
                <SectionsView sections={customTab.sections} onOpen={(srcs, i) => setGal({ srcs, i })} />
                {!customTab.auto && customTab.sections.length === 0 && <p className="hint">아직 내용이 없습니다</p>}
              </>
            )}
          </div>
        </div>

        {gal && <Lightbox srcs={gal.srcs} index={gal.i} onClose={() => setGal(null)} />}
        {lbOpen && face?.imgId && (
          <Lightbox srcs={withImg.map(f => f.imgId!)} index={Math.max(withImg.findIndex(f => f.id === face.id), 0)} onClose={() => setLbOpen(false)} />
        )}
      </div>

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
