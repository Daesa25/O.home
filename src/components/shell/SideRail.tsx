'use client';
/**
 * 왼쪽 메뉴(레일) — 상단 바에 있던 메뉴(소개·드림·자놀 …)를 왼쪽으로 옮긴 것.
 *
 *  - 메뉴 관리에서 정한 구성·순서·이름·공개 범위를 그대로 따른다 (TopBar와 같은 buildMenu).
 *  - 글 목록·메인 같은 화면에서는 보이고, 글 안으로 들어가면(예: /oc/주소, /tchars/주소) 숨겨서 넓게 쓴다.
 *  - 메뉴는 화면 세로 가운데에 놓인다. 알림·로그인(상단 바)은 이 메뉴 위쪽에 모인다.
 *  - 지금 있는 곳은 세로 선 위의 점(accent 색)으로 표시한다. 점·글자는 움직이지 않는다 —
 *    하위 메뉴는 마우스를 올리면 오른쪽에 뜨는 작은 창으로 보여 줘서 다른 항목이 밀리지 않는다.
 *  - 상위 메뉴를 누르면 하위 메뉴 중 맨 위 항목으로 이동한다.
 *  - 폭은 좁게(약 120px). 화면이 좁아지면(마우스를 올릴 수 없는 화면 포함) 상단의 가로 줄로 바뀌고, 이때는 눌러서 하위 메뉴를 연다.
 */
import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { boardEntries, useMenuSettings, buildMenu } from '@/lib/menuStore';
import { useBoards } from '@/lib/boardStore';
import { useSections, sectionMenuEntries } from '@/lib/sectionStore';
import { useCustomLinks, linkEntries } from '@/lib/linkStore';
import { useAuth } from '@/lib/auth';
import { useMainStore } from '@/lib/mainStore';
import { refreshPage } from '@/lib/pageRefresh';
import { NOTIF_EVENT, readNotifs } from '@/lib/notifStore';

const RAIL_W = 124;       // 넓은 화면에서 왼쪽 메뉴가 차지하는 폭(px)
const NARROW = 860;       // 이 폭 이하에서는 가로 줄
const BAR_H = 40;         // 가로 줄일 때 높이(px)

/** 글 안(상세·작성·수정)인지 — 이때는 왼쪽 메뉴를 숨긴다 */
export function isInnerPath(path: string): boolean {
  const seg = path.split('/').filter(Boolean);
  if (seg.length < 2) return false;
  // 두 칸짜리여도 목록인 곳
  if (seg[0] === 'mypage' || seg[0] === 'backup' || seg[0] === 'settings') return false;
  return true;
}

/** 메뉴 주소(?쿼리 포함)가 지금 주소와 맞는지 */
function hits(href: string, path: string, search: string): boolean {
  const [hp, hq] = href.split('?');
  if (!(path === hp || path.startsWith(hp + '/'))) return false;
  if (!hq) return true;
  const want = new URLSearchParams(hq);
  const have = new URLSearchParams(search);
  for (const [k, v] of Array.from(want.entries())) if (have.get(k) !== v) return false;
  return true;
}

/** 같은 경로가 여러 항목(예: 게시판 여러 개)이면 가장 구체적인 하나만 고른다 */
function bestHref(hrefs: string[], path: string, search: string): string | null {
  let best: string | null = null;
  let score = -1;
  for (const h of hrefs) {
    if (!hits(h, path, search)) continue;
    const s = h.length;
    if (s > score) { best = h; score = s; }
  }
  return best;
}

export function SideRail() {
  const { user, isAdmin } = useAuth();
  const { guardNav } = useMainStore();
  const router = useRouter();
  const pathname = usePathname();
  const [menuSet, , menuLoaded] = useMenuSettings();
  const { boards, loaded: boardsLoaded } = useBoards();
  const { map: secMap } = useSections();
  const { links } = useCustomLinks();
  const ready = menuLoaded && boardsLoaded;
  const menu = ready
    ? buildMenu(menuSet, [...boardEntries(boards), ...sectionMenuEntries(secMap), ...linkEntries(links)], { loggedIn: !!user, isAdmin, id: user?.id })
    : [];

  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const leaveTimer = useRef<number | null>(null);
  const [narrow, setNarrow] = useState(false);
  const [unread, setUnread] = useState<Set<string>>(new Set());
  const boxRef = useRef<HTMLElement>(null);

  // 지금 주소의 쿼리(게시판 번호 등) — 경로가 바뀔 때 다시 읽는다
  useEffect(() => { setSearch(window.location.search); setOpen(null); }, [pathname]);
  useEffect(() => {
    const on = () => setSearch(window.location.search);
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);

  // 화면 폭 — 좁으면 가로 줄
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${NARROW}px)`);
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  // 안 읽은 알림이 가리키는 메뉴에 점
  useEffect(() => {
    const load = () => {
      if (!user) { setUnread(new Set()); return; }
      setUnread(new Set(readNotifs().filter(n => n.toUserId === user.id && !n.read).map(n => n.href)));
    };
    load();
    window.addEventListener(NOTIF_EVENT, load);
    window.addEventListener('storage', load);
    return () => { window.removeEventListener(NOTIF_EVENT, load); window.removeEventListener('storage', load); };
  }, [user]);

  // 바깥을 누르면 하위 메뉴 창 닫기
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!boxRef.current?.contains(e.target as Node)) setOpen(null); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const inner = isInnerPath(pathname);
  const visible = ready && menu.length > 0 && !inner;

  // 본문이 비켜 설 자리 — 메인 영역(#appMain)이 이 값만큼 안쪽 여백을 둔다
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--rail-w', visible && !narrow ? `${RAIL_W}px` : '0px');
    root.setProperty('--rail-h', visible && narrow ? `${BAR_H}px` : '0px');
    const el = document.documentElement;
    if (visible && !narrow) el.setAttribute('data-rail', '1'); else el.removeAttribute('data-rail');
    return () => { root.setProperty('--rail-w', '0px'); root.setProperty('--rail-h', '0px'); el.removeAttribute('data-rail'); };
  }, [visible, narrow]);

  if (!visible) return null;

  // 마우스를 올리면 열고, 벗어나면 잠깐 있다가 닫는다 (창으로 옮겨 가는 동안 닫히지 않게)
  const hoverOpen = (key: string) => {
    if (narrow) return;
    if (leaveTimer.current) { window.clearTimeout(leaveTimer.current); leaveTimer.current = null; }
    setOpen(key);
  };
  const hoverClose = () => {
    if (narrow) return;
    if (leaveTimer.current) window.clearTimeout(leaveTimer.current);
    leaveTimer.current = window.setTimeout(() => setOpen(null), 140);
  };

  const nav = (href: string) => {
    setOpen(null);
    if (/^https?:\/\//.test(href)) { window.open(href, '_blank'); return; }
    if (guardNav(href)) return;
    // 같은 곳을 다시 누르면 그 페이지만 새로 불러온다 (TopBar와 같은 동작)
    if (href === pathname + search) { refreshPage(); return; }
    router.push(href);
  };

  const all: string[] = [];
  menu.forEach(m => { if (m.href) all.push(m.href); (m.children ?? []).forEach(c => all.push(c.href)); });
  const cur = bestHref(all, pathname, search);

  return (
    <aside className={`siderail${narrow ? ' is-bar' : ''}`} ref={boxRef} aria-label="메인 메뉴">
      <ul className="sr-track">
        {menu.map(item => {
          const kids = item.children;
          const key = item.label;
          const isOn = kids ? kids.some(c => c.href === cur) : item.href === cur;
          const dot = kids ? kids.some(c => unread.has(c.href)) : !!item.href && unread.has(item.href);
          return (
            <li className={`sr-item${isOn ? ' on' : ''}${open === key ? ' open' : ''}`} key={key}
              onMouseEnter={() => kids && hoverOpen(key)} onMouseLeave={hoverClose}
              onFocus={() => kids && hoverOpen(key)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) hoverClose(); }}>
              <button type="button" className="sr-btn" aria-haspopup={kids ? 'menu' : undefined} aria-expanded={kids ? open === key : undefined}
                onClick={() => {
                  if (!kids) { nav(item.href!); return; }
                  // 넓은 화면: 누르면 하위 메뉴 중 맨 위로 이동 · 좁은 화면(호버 없음): 눌러서 하위 메뉴 열기
                  if (narrow) setOpen(o => (o === key ? null : key)); else nav(kids[0].href);
                }}>
                <i className="sr-dot" aria-hidden />
                <span className="sr-txt">{item.label}</span>
                {dot && <small className="sr-nd">●</small>}
                {kids && <em className="sr-car" aria-hidden>›</em>}
              </button>
              {kids && open === key && (
                <div className="sr-fly" role="menu">
                  {kids.map(c => (
                    <button type="button" role="menuitem" key={c.href} className={c.href === cur ? 'on' : ''} onClick={() => nav(c.href)}>
                      {c.label}{unread.has(c.href) && <small className="sr-nd">●</small>}
                    </button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
