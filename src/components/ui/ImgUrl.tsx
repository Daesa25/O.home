'use client';
/**
 * 「주소로 넣기」 — 이미지를 올리는 모든 자리에 붙는 버튼.
 * 다른 곳에 있는 이미지 주소(https://…)를 붙여넣으면 그대로 돌려준다.
 * 파일을 올리는 것과 달리 이 사이트 저장소에는 아무것도 복사하지 않는다 — 주소만 저장하므로
 * 그 사이트에서 이미지를 지우거나 외부 사용을 막으면 안 보일 수 있다 (안내 문구에 적어 둔다).
 * 주소는 blobStore가 이미 http(s) 주소를 그대로 쓰도록 되어 있어, 올린 이미지와 같은 자리에 같은 모양으로 들어간다.
 */
import React, { useState } from 'react';
import { Modal } from './Modal';
import { KTextarea } from './Kit';
import { useToast } from './Toast';

/** 붙여넣은 글에서 이미지 주소만 뽑는다 — 공백·줄바꿈으로 나누고, http(s)가 아니면 null */
export function parseImageUrls(text: string): string[] | null {
  const urls = text.split(/\s+/).map(x => x.trim()).filter(Boolean);
  if (!urls.length) return [];
  return urls.every(u => /^https?:\/\/\S+$/i.test(u)) ? urls : null;
}

export function ImgUrlButton({ onAdd, multiple, label, className, style, title }: {
  /** 넣을 주소들 — multiple이 아니면 항상 1개 */
  onAdd: (urls: string[]) => void;
  multiple?: boolean;
  label?: string;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  const submit = () => {
    const urls = parseImageUrls(text);
    if (urls === null) { toast('주소는 http:// 또는 https:// 로 시작해야 해요'); return; }
    if (!urls.length) return;
    onAdd(multiple ? urls : [urls[0]]);
    setText('');
    setOpen(false);
  };

  return (
    <>
      <button type="button" className={className ?? 'btn btn-ghost'} title={title}
        style={{ padding: '5px 12px', fontSize: 11, ...style }}
        onClick={e => { e.preventDefault(); e.stopPropagation(); setOpen(true); }}>
        {label ?? '주소로 넣기'}
      </button>
      {/* 모달은 포털이라 React 이벤트가 이 버튼의 부모(업로드 영역 등)로 올라가 파일 창을 또 열 수 있다 — 여기서 막는다 */}
      <span style={{ display: 'contents' }} onClick={stop} onMouseDown={stop} onKeyDown={stop} onDragOver={stop} onDrop={stop}>
        <Modal open={open} small title="이미지 주소로 넣기"
          desc={multiple ? '이미지 주소(https://…)를 붙여넣어 주세요. 여러 장은 줄마다 하나씩 적어요.' : '이미지 주소(https://…)를 붙여넣어 주세요.'}
          onClose={() => { setOpen(false); setText(''); }}
          actions={(
            <>
              <button type="button" className="btn btn-ghost" onClick={() => { setOpen(false); setText(''); }}>취소</button>
              <button type="button" className="btn btn-dark" onClick={submit}>넣기</button>
            </>
          )}>
          <KTextarea autoFocus placeholder="https://…" value={text} onChange={e => setText(e.target.value)}
            style={{ minHeight: multiple ? 96 : 56 }}
            onKeyDown={e => { if (!multiple && e.key === 'Enter') { e.preventDefault(); submit(); } }} />
          <p style={{ margin: '10px 0 0', fontSize: 11.5, lineHeight: 1.6, color: 'var(--faint)' }}>
            다른 사이트의 이미지는 그쪽에서 지우거나 외부 사용을 막으면 안 보일 수 있어요. 오래 둘 그림은 파일로 올리는 걸 추천해요.
          </p>
        </Modal>
      </span>
    </>
  );
}
