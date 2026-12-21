'use client';
// TRPG 캐릭터 등록/수정 폼 (v1.9) — 페이지형.
// 이미지 방식: 단일 인장(표정마다 개별 1:1 크롭) / 스탠딩 인장(모든 파일의 가로세로 크기 동일 강제 —
// 썸네일 크롭 위치를 한 번만 잡아 전 표정에 공유). 표정: 라벨 · ⠿ 순서 · 첫 장 = 대표
import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocalList, newId } from '@/lib/postStore';
import { TrpgChar, TrpgFace, TcGauge, TcStatBox, TcPair, TcSkill, TcRelation, TcTab, TCHAR_SEED } from '@/lib/tcharStore';
import { putBlob, getBlob, useBlobUrl } from '@/lib/blobStore';
import { CropEditor, CropImg, CropValue } from '@/components/ui/CropEditor';
import { KInput, KStep } from '@/components/ui/Kit';
import { DragList } from '@/components/ui/DragList';
import { Modal, useConfirmDelete } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { EdTabs, Fld, TabsEditor, ImageField, ColorField } from '@/components/owner/shared';
import { TcRelationsEditor } from './tcharParts';
import { TcInfoEditor, TcSkillsEditor, legacyToBoxes } from './tcharInfo';
import { ImgUrlButton } from '@/components/ui/ImgUrl';

type Sub = 'basic' | 'image' | 'info' | 'skills' | 'tabs';
const SUBS: { key: Sub; label: string }[] = [
  { key: 'basic', label: '기본 정보' },
  { key: 'image', label: '이미지 · 표정' },
  { key: 'info', label: '정보 (능력치)' },
  { key: 'skills', label: '기능' },
  { key: 'tabs', label: '소지품 · ETC · 탭' },
];
/** 새 캐릭터의 처음 탭 — 「정보」와 「기능」은 따로 있고, 여기서는 소지품 / ETC (내용은 나중에 정해요) */
const defaultTabs = (): TcTab[] => [
  { id: `t-${newId()}`, name: '소지품', sections: [] },
  { id: `t-${newId()}`, name: 'ETC', sections: [] },
];

/** 예전 방식(리치 에디터 HTML)의 설명을 글자만 뽑는다 — 소개 탭의 글 칸으로 옮길 때 쓴다 */
const htmlToText = (h: string) => h
  .replace(/<\/(p|div|h[1-6]|li|blockquote)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
  .replace(/\n{3,}/g, '\n\n').trim();

interface FaceDraft {
  id: string;
  label: string;
  imgId?: string;            // 저장돼 있던 이미지 (수정 모드)
  file?: File;               // 새 업로드
  url?: string;              // objectURL 미리보기
  crop?: CropValue;          // 단일 인장 모드의 개별 크롭
  ph?: string;               // 시드 데모
  w?: number; h?: number;    // 원본 크기 (스탠딩 검증)
}

const imgDims = (src: string) => new Promise<{ w: number; h: number }>((resolve, reject) => {
  const im = new Image();
  im.onload = () => resolve({ w: im.naturalWidth, h: im.naturalHeight });
  im.onerror = reject;
  im.src = src;
});

/** 표정 행 썸네일 (1:1 크롭 미리보기) */
function FaceThumb({ f, crop }: { f: FaceDraft; crop?: CropValue }) {
  const loaded = useBlobUrl(f.imgId);
  const src = f.url ?? loaded;
  if (!src) return <div className={`ph ${f.ph ?? 'cool'}`} style={{ position: 'absolute', inset: 0 }} />;
  return <CropImg src={src} crop={crop} />;
}

/** 표정 원본 전체 보기 (v1.9) — 썸네일 클릭 시 크롭 없이 원본 그대로 */
function FaceViewModal({ f, onClose }: { f: FaceDraft; onClose: () => void }) {
  const loaded = useBlobUrl(f.imgId);
  const src = f.url ?? loaded;
  return (
    <Modal open onClose={onClose} title={f.label || undefined}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={f.label} style={{ display: 'block', maxWidth: '100%', maxHeight: '72vh', margin: '0 auto', borderRadius: 10 }} />
      ) : (
        <div className={`ph ${f.ph ?? 'cool'}`} style={{ height: 280, borderRadius: 10 }} />
      )}
    </Modal>
  );
}

/** 크롭 편집기 소스 — 새 파일이면 objectURL, 저장본이면 blob 로드 */
function FaceCropModal({ f, initial, onClose, onApply }: {
  f: FaceDraft; initial?: CropValue; onClose: () => void; onApply: (c: CropValue) => void;
}) {
  const loaded = useBlobUrl(f.imgId);
  const src = f.url ?? loaded;
  if (!src) return null;
  return <CropEditor open src={src} aspect="1:1" initial={initial} onClose={onClose} onApply={onApply} />;
}

export function TCharForm({ editId }: { editId?: string }) {
  const router = useRouter();
  const toast = useToast();
  const del = useConfirmDelete();
  const [tchars, setTchars, loaded] = useLocalList<TrpgChar>('ohome.tchars.v1', TCHAR_SEED);
  const orig = editId ? tchars.find(c => c.id === editId) : undefined;

  const [name, setName] = useState(orig?.name ?? '');
  const [scenario, setScenario] = useState(orig?.scenario ?? '');
  const [rule, setRule] = useState(orig?.rule ?? '');
  const [role, setRole] = useState(orig?.role ?? '');
  const [desc, setDesc] = useState(orig?.desc ?? '');
  const [en, setEn] = useState(orig?.en ?? '');
  const [nick, setNick] = useState(orig?.nick ?? '');
  const [intro, setIntro] = useState(orig?.intro ?? '');
  const [color, setColor] = useState(orig?.color ?? '');
  const [sd, setSd] = useState(orig?.sd ?? '');
  const [sdSize, setSdSize] = useState(orig?.sdSize ?? 24);
  const [gauges, setGauges] = useState<TcGauge[]>(orig?.gauges ?? []);
  // 예전 「능력치 막대」로 적어 둔 값은 능력치 칸으로 옮겨서 보여 준다
  const [statBoxes, setStatBoxes] = useState<TcStatBox[]>(orig?.statBoxes ?? (orig?.stats?.length ? legacyToBoxes(orig.stats) : []));
  const [extras, setExtras] = useState<TcPair[]>(orig?.extras ?? []);
  const [skills, setSkills] = useState<TcSkill[]>(orig?.skills ?? []);
  const [relations, setRelations] = useState<TcRelation[]>(orig?.relations ?? []);
  const [tabs, setTabs] = useState<TcTab[]>(() => orig?.tabs ?? (editId ? [] : defaultTabs()));
  const [sub, setSub] = useState<Sub>('basic');
  const [imgMode, setImgMode] = useState<'stamp' | 'standing'>(orig?.imgMode ?? 'stamp');
  const [sharedCrop, setSharedCrop] = useState<CropValue | undefined>(orig?.crop);
  const [stdDims, setStdDims] = useState<{ w: number; h: number } | null>(
    orig?.stdW && orig?.stdH ? { w: orig.stdW, h: orig.stdH } : null);
  const [faces, setFaces] = useState<FaceDraft[]>(() =>
    (orig?.faces ?? []).map(f => ({ id: f.id, label: f.label ?? '', imgId: f.imgId, crop: f.crop, ph: f.ph })));
  const [cropFor, setCropFor] = useState<FaceDraft | null>(null);      // 단일 인장 — 개별 크롭
  const [viewFor, setViewFor] = useState<FaceDraft | null>(null);      // 썸네일 클릭 — 원본 전체 보기 (v1.9)
  const [sharedCropOpen, setSharedCropOpen] = useState(false);         // 스탠딩 — 공유 크롭
  const fileRef = useRef<HTMLInputElement>(null);

  // 수정 모드 — 저장본은 mount 후에 로드되므로, 로드가 끝나면 폼을 한 번 채움
  // (첫 렌더의 useState 초기값 시점엔 orig가 아직 시드뿐이라 직접 등록한 캐릭터는 비어 있던 버그 수정)
  const hydrated = useRef(false);
  useEffect(() => {
    if (!editId || !loaded || hydrated.current) return;
    const o = tchars.find(c => c.id === editId);
    if (!o) return;
    hydrated.current = true;
    setName(o.name); setScenario(o.scenario ?? ''); setRule(o.rule ?? ''); setRole(o.role ?? '');
    setDesc(o.desc ?? '');
    setEn(o.en ?? ''); setNick(o.nick ?? ''); setIntro(o.intro ?? ''); setColor(o.color ?? ''); setSd(o.sd ?? ''); setSdSize(o.sdSize ?? 24);
    setGauges(o.gauges ?? []); setStatBoxes(o.statBoxes ?? (o.stats?.length ? legacyToBoxes(o.stats) : [])); setExtras(o.extras ?? []); setSkills(o.skills ?? []);
    setRelations(o.relations ?? []); setTabs(o.tabs ?? []);
    setImgMode(o.imgMode ?? 'stamp');
    setSharedCrop(o.crop);
    setStdDims(o.stdW && o.stdH ? { w: o.stdW, h: o.stdH } : null);
    setFaces((o.faces ?? []).map(f => ({ id: f.id, label: f.label ?? '', imgId: f.imgId, crop: f.crop, ph: f.ph })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId, loaded, tchars]);

  // 스탠딩 기준 크기 — 첫 이미지에서 확정 (기존 저장분은 저장된 기준값 사용)
  const resolveBase = async (): Promise<{ w: number; h: number } | null> => {
    if (stdDims) return stdDims;
    const first = faces.find(f => f.url || f.imgId);
    if (!first) return null;
    const src = first.url ?? (first.imgId ? URL.createObjectURL((await getBlob(first.imgId))!) : null);
    if (!src) return null;
    const d = await imgDims(src);
    setStdDims(d);
    return d;
  };

  const addFaces = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const picked = Array.from(list); // 라이브 FileList 즉시 복사
    const items: FaceDraft[] = [];
    let base = imgMode === 'standing' ? await resolveBase() : null;
    for (const f of picked) {
      const url = URL.createObjectURL(f);
      const d = await imgDims(url).catch(() => null);
      if (!d) { toast(`이미지를 읽을 수 없습니다: ${f.name}`); continue; }
      if (imgMode === 'standing') {
        // 스탠딩 인장 — 모든 파일의 가로세로 크기가 같아야 썸네일 위치를 공유할 수 있음 (v1.9)
        if (!base) { base = d; setStdDims(d); }
        else if (d.w !== base.w || d.h !== base.h) {
          toast(`크기가 달라 제외되었습니다: ${f.name} (기준 ${base.w}×${base.h})`);
          URL.revokeObjectURL(url);
          continue;
        }
      }
      items.push({ id: newId(), label: '', file: f, url, w: d.w, h: d.h });
    }
    if (items.length === 0) return;
    setFaces(fs => [...fs, ...items]);
    // 첫 이미지면 바로 썸네일 위치 잡기
    if (faces.length === 0) {
      if (imgMode === 'standing') setSharedCropOpen(true);
      else setCropFor(items[0]);
    }
  };

  /** 이미지 주소로 표정 추가 — 파일을 올리지 않고 주소만 저장한다 (크기 검사는 올린 파일과 똑같이) */
  const addFaceUrls = async (urls: string[]) => {
    const items: FaceDraft[] = [];
    let base = imgMode === 'standing' ? await resolveBase() : null;
    for (const u of urls) {
      const d = await imgDims(u).catch(() => null);
      if (!d) { toast(`이미지를 읽을 수 없습니다: ${u}`); continue; }
      if (imgMode === 'standing') {
        if (!base) { base = d; setStdDims(d); }
        else if (d.w !== base.w || d.h !== base.h) {
          toast(`크기가 달라 제외되었습니다: ${u} (기준 ${base.w}×${base.h})`);
          continue;
        }
      }
      items.push({ id: newId(), label: '', imgId: u, url: u, w: d.w, h: d.h });
    }
    if (items.length === 0) return;
    setFaces(fs => [...fs, ...items]);
    if (faces.length === 0) {
      if (imgMode === 'standing') setSharedCropOpen(true);
      else setCropFor(items[0]);
    }
  };

  const save = async () => {
    if (!name.trim()) { toast('이름을 입력해 주세요'); return; }
    // 예전 「간단한 설명」에 글이 있었다면 지우지 않고 첫 일반 탭의 글 칸(소개)으로 옮긴다
    let outTabs = tabs;
    const legacy = htmlToText(desc);
    if (legacy) {
      const sec = { id: `s-${newId()}`, title: '소개', en: 'INTRO', rows: [] as [string, string][], text: legacy, images: [] as string[] };
      const idx = outTabs.findIndex(t => !t.auto);
      outTabs = idx >= 0
        ? outTabs.map((t, i) => (i === idx ? { ...t, sections: [sec, ...t.sections] } : t))
        : [{ id: `t-${newId()}`, name: '프로필', sections: [sec] }, ...outTabs];
    }
    const outFaces: TrpgFace[] = [];
    for (const f of faces) {
      outFaces.push({
        id: f.id, label: f.label.trim() || undefined,
        imgId: f.file ? await putBlob(f.file) : f.imgId,
        crop: imgMode === 'stamp' ? f.crop : undefined,
        ph: f.ph,
      });
    }
    if (outFaces.length === 0) outFaces.push({ id: newId(), label: '기본', ph: 'cool' });
    const patch = {
      name: name.trim(), scenario: scenario.trim(), rule: rule.trim(), role: role.trim(),
      desc: '', faces: outFaces, imgMode,
      en: en.trim() || undefined, nick: nick.trim() || undefined,
      intro: intro.trim() || undefined, color: color || undefined, sd: sd || undefined, sdSize,
      gauges: gauges.filter(g => g.name.trim()), statBoxes: statBoxes.filter(b => b.name.trim()),
      extras: extras.filter(x => x.label.trim()), skills: skills.filter(s => s.name.trim()),
      stats: undefined, statMax: undefined,   // 예전 능력치 막대는 위 능력치 칸으로 옮겨 졌다
      relations: relations.filter(r => (r.kind ? !!r.ref : !!(r.name ?? '').trim())),
      tabs: outTabs,
      crop: imgMode === 'standing' ? sharedCrop : undefined,
      stdW: imgMode === 'standing' ? stdDims?.w : undefined,
      stdH: imgMode === 'standing' ? stdDims?.h : undefined,
    };
    if (orig) {
      setTchars(tchars.map(c => c.id === orig.id ? { ...c, ...patch } : c));
      toast('저장되었습니다');
    } else {
      setTchars([{ id: newId(), ph: 'cool', ...patch }, ...tchars]);
      toast('캐릭터가 등록되었습니다');
    }
    router.push('/tchars');
  };

  const firstFace = faces.find(f => f.url || f.imgId);

  return (
    <>
      <div className="panel ed">
        <EdTabs tabs={SUBS} value={sub} onChange={setSub} />

        {sub === 'basic' && (
          <>
            <div className="ed-grid">
              <Fld label="Name"><KInput value={name} onChange={e => setName(e.target.value)} /></Fld>
              <Fld label="한문 표기 (이름 아래에 나와요)"><KInput value={nick} onChange={e => setNick(e.target.value)} /></Fld>
              <Fld label="영문 이름"><KInput value={en} onChange={e => setEn(e.target.value)} /></Fld>
              <Fld label="한 줄 소개 (이름 아래에 굵게)"><KInput value={intro} onChange={e => setIntro(e.target.value)} /></Fld>
              {/* PL · GMPC · HO1 등 자유 표기 */}
              <Fld label="Role"><KInput value={role} onChange={e => setRole(e.target.value)} /></Fld>
              <Fld label="Scenario"><KInput value={scenario} onChange={e => setScenario(e.target.value)} /></Fld>
              <Fld label="Rule"><KInput value={rule} onChange={e => setRule(e.target.value)} /></Fld>
            </div>
            <div className="ed-card">
              <ColorField label="대표색 (게시글의 강조 색)" value={color} onChange={setColor} />
            </div>
          </>
        )}

        {sub === 'image' && (
          <div className="ed-card">
      {/* 이미지 방식 + 표정 목록 */}
      <div>
        <label className="k-label" style={{ marginBottom: 7 }}>이미지 방식</label>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="mini-seg">
            <button className={imgMode === 'stamp' ? 'on' : ''} onClick={() => setImgMode('stamp')}>단일 인장</button>
            <button className={imgMode === 'standing' ? 'on' : ''} onClick={() => setImgMode('standing')}>스탠딩 인장</button>
          </div>
          {imgMode === 'standing' && (
            <>
              {stdDims && <span style={{ fontSize: 11, color: 'var(--faint)' }}>기준 {stdDims.w}×{stdDims.h}</span>}
              {firstFace && (
                <button className="btn btn-ghost" style={{ padding: '5px 11px', fontSize: 11 }}
                  onClick={() => setSharedCropOpen(true)}>✂ 썸네일 위치 (전 표정 공유)</button>
              )}
            </>
          )}
        </div>
        <p className="hint" style={{ margin: '6px 0 8px' }}>
          {imgMode === 'standing'
            ? '스탠딩 인장은 모든 표정 파일의 가로세로 크기가 같아야 합니다 — 썸네일 위치를 한 번만 잡아 전 표정에 적용'
            : '단일 인장은 표정마다 1:1 썸네일 위치를 따로 지정합니다'}
        </p>
        <div className="upzone" style={{ marginBottom: 8 }} onClick={() => fileRef.current?.click()}
          onDragOver={e => e.preventDefault()}
          onDrop={e => { e.preventDefault(); addFaces(e.dataTransfer.files); }}>
          <b style={{ display: 'block', marginBottom: 3 }}>
            {faces.length === 0 ? '표정 이미지를 끌어다 놓거나 클릭' : '＋ ADD FACE'}
          </b>
          표정별로 여러 장 등록 · ⠿ 드래그로 순서 · 첫 장이 대표
        </div>
        <input ref={fileRef} type="file" accept="image/*" multiple style={{ display: 'none' }}
          onChange={e => { addFaces(e.target.files); e.target.value = ''; }} />
        <div style={{ margin: '-2px 0 8px' }}><ImgUrlButton multiple onAdd={addFaceUrls} /></div>
        <DragList items={faces} keyOf={f => f.id} onReorder={setFaces}
          render={(f, i) => (
            <div className="upfile-row" style={{ width: '100%' }}>
              <span className="drag-h">⠿</span>
              <span className="mw-no">{i + 1}</span>
              <div className="pv" style={{ width: 44, height: 44, borderRadius: 9, overflow: 'hidden', position: 'relative', flexShrink: 0, cursor: 'var(--cur-pointer,pointer)' }}
                onClick={() => setViewFor(f)}>
                <FaceThumb f={f} crop={imgMode === 'standing' ? sharedCrop : f.crop} />
              </div>
              <KInput placeholder="표정 이름 (선택)" value={f.label}
                onChange={e => setFaces(l => l.map(x => x.id === f.id ? { ...x, label: e.target.value } : x))}
                style={{ flex: 1 }} />
              {imgMode === 'stamp' && (
                <button className="btn btn-ghost" style={{ padding: '5px 10px', fontSize: 10, whiteSpace: 'nowrap' }}
                  onClick={() => setCropFor(f)}>✂ 위치</button>
              )}
              <span className="fx" onClick={() =>
                del.ask('이 표정을 삭제하시겠습니까?', () => setFaces(l => l.filter(x => x.id !== f.id)))}>✕</span>
            </div>
          )} />
      </div>

            <ImageField label="SD 캐릭터" value={sd} onChange={setSd} />
            <div className="cx-row">
              <span className="cx-lb oc-fl">SD 크기</span>
              <KStep value={sdSize} min={10} max={50} step={2} suffix="%" onChange={setSdSize} />
              <span className="cx-lb">스탠딩 위에 작게 겹쳐 보이는 SD 이미지의 크기 (스탠딩 폭에 대한 비율)</span>
            </div>
          </div>
        )}

        {sub === 'info' && (
          <TcInfoEditor gauges={gauges} boxes={statBoxes} extras={extras}
            onGauges={fn => setGauges(prev => fn(prev))} onBoxes={fn => setStatBoxes(prev => fn(prev))} onExtras={fn => setExtras(prev => fn(prev))} />
        )}

        {sub === 'skills' && <TcSkillsEditor skills={skills} onSkills={fn => setSkills(prev => fn(prev))} />}

        {sub === 'tabs' && (
          <TabsEditor<TcTab> tabs={tabs} withAuto autoLabel="관계 탭 (관계 목록 보여주기)"
            make={() => ({ id: `t-${newId()}`, name: '', sections: [] })}
            edit={fn => setTabs(prev => fn(prev))}
            extra={() => <TcRelationsEditor relations={relations} edit={fn => setRelations(prev => fn(prev))} />} />
        )}
      </div>

      <div className="ed-bar">
        <span>{orig ? '캐릭터를 수정하는 중' : '새 캐릭터를 등록하는 중'} — {orig ? 'SAVE' : 'ADD'}를 눌러야 저장돼요</span>
        <button className="btn btn-ghost" onClick={() => router.push('/tchars')}>CANCEL</button>
        <button className="btn btn-dark" onClick={save}>{orig ? 'SAVE' : 'ADD'}</button>
      </div>

      {/* 단일 인장 — 표정별 개별 크롭 */}
      {cropFor && imgMode === 'stamp' && (
        <FaceCropModal f={faces.find(x => x.id === cropFor.id) ?? cropFor}
          initial={faces.find(x => x.id === cropFor.id)?.crop}
          onClose={() => setCropFor(null)}
          onApply={c => {
            setFaces(l => l.map(x => x.id === cropFor.id ? { ...x, crop: c } : x));
            setCropFor(null);
          }} />
      )}
      {/* 스탠딩 인장 — 공유 크롭 (첫 이미지 기준, 전 표정 동일 적용) */}
      {sharedCropOpen && firstFace && (
        <FaceCropModal f={firstFace} initial={sharedCrop}
          onClose={() => setSharedCropOpen(false)}
          onApply={c => { setSharedCrop(c); setSharedCropOpen(false); }} />
      )}
      {/* 썸네일 클릭 — 원본 전체 보기 (v1.9) */}
      {viewFor && <FaceViewModal f={faces.find(x => x.id === viewFor.id) ?? viewFor} onClose={() => setViewFor(null)} />}
      {del.element}
    </>
  );
}
